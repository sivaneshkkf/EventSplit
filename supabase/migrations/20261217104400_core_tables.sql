-- EventSplit migration 3/6: core tables (spec §11), constraints and indexes.
--
-- Conventions (decided with the user, see README "Decisions"):
--  * event_members.id is the financial identity. Payments, splits and
--    settlements point at member ids; invited people have user_id = null
--    until they register and accept.
--  * Event-scoped actor columns (submitted_by, approved_by, reviewer_id,
--    invited_by, uploaded_by, changed_by, settlements.created_by/confirmed_by,
--    audit_logs.actor_id, event_activity.actor_id) hold event_members.id.
--    events.created_by, expense_categories.created_by, notifications.user_id
--    and user_devices.user_id hold profiles.id (they are not event-scoped).
--  * Money is numeric(14,2); payments, settlements and expense amounts > 0,
--    split shares >= 0.
--  * Status-like columns are text + CHECK (easier to change than enums).
--  * Composite foreign keys (event_id, member_id) -> event_members(event_id, id)
--    make it impossible to point at a member of a different event.
--  * Members leave by status change (left/removed), never by delete.
--  * expenses.id doubles as the offline idempotency key: the client may supply
--    its own UUID, so a replayed offline submit finds the existing row.
--
-- RLS is enabled and policies are created in migration 5. Every write to
-- these tables (except the few direct writes listed there) goes through
-- security-definer RPCs added in later phases.

-- ---------------------------------------------------------------------------
-- events
-- ---------------------------------------------------------------------------

create table public.events (
  id                        uuid primary key default gen_random_uuid(),
  name                      text not null check (char_length(btrim(name)) between 1 and 120),
  description               text check (description is null or char_length(description) <= 2000),
  event_type                text not null default 'other' check (event_type in (
                              'travel', 'tour', 'bike_trip', 'road_trip', 'family_function', 'birthday_party',
                              'wedding', 'office_outing', 'sports', 'camping', 'picnic', 'other')),
  location                  text check (location is null or char_length(location) <= 200),
  start_date                date not null,
  end_date                  date,
  currency                  text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  budget                    numeric(14, 2) check (budget is null or budget >= 0),
  cover_image               text check (cover_image is null or char_length(cover_image) <= 1024),
  status                    text not null default 'draft' check (status in (
                              'draft', 'upcoming', 'active', 'completed', 'cancelled', 'archived')),
  -- Event setting from spec §6.5; not in the §11 field list. Decided: on by default.
  require_expense_approval  boolean not null default true,
  created_by                uuid references public.profiles (id) on delete set null,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint events_end_after_start check (end_date is null or end_date >= start_date)
);

create index events_created_by_idx on public.events (created_by);

create trigger events_set_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- event_members
-- ---------------------------------------------------------------------------

create table public.event_members (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events (id) on delete cascade,
  user_id       uuid references public.profiles (id) on delete set null,
  display_name  text not null check (char_length(btrim(display_name)) between 1 and 80),
  phone         text check (phone is null or char_length(phone) <= 20),
  email         text check (email is null or char_length(email) <= 254),
  role          text not null default 'participant' check (role in ('organizer', 'admin', 'participant')),
  status        text not null default 'invited' check (status in ('invited', 'active', 'left', 'removed')),
  joined_at     timestamptz,
  created_at    timestamptz not null default now(),
  -- Target for composite foreign keys from event-scoped tables.
  constraint event_members_event_id_id_key unique (event_id, id),
  -- The organizer is always a registered user.
  constraint event_members_organizer_registered check (role <> 'organizer' or user_id is not null)
);

-- At most one active organizer per event. ("At least one" is enforced by
-- doing every role change inside a single RPC.)
create unique index event_members_one_active_organizer
  on public.event_members (event_id)
  where role = 'organizer' and status = 'active';

-- At most one active membership per registered user per event. Also the
-- index the RLS helpers use for (event_id, user_id) lookups.
create unique index event_members_one_active_membership
  on public.event_members (event_id, user_id)
  where user_id is not null and status = 'active';

create index event_members_user_id_idx on public.event_members (user_id) where user_id is not null;

-- ---------------------------------------------------------------------------
-- invitations. Only the SHA-256 hex of the token is stored; the raw token is
-- returned once, inside the /invite/<token> link. token_hash is never
-- selectable by API roles (column grants in migration 5).
-- ---------------------------------------------------------------------------

create table public.invitations (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events (id) on delete cascade,
  member_id    uuid not null,
  invited_by   uuid,
  token_hash   text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  role         text not null default 'participant' check (role in ('admin', 'participant')),
  -- Decided: invitation links live 7 days.
  expires_at   timestamptz not null default (now() + interval '7 days'),
  accepted_at  timestamptz,
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'expired', 'revoked')),
  created_at   timestamptz not null default now(),
  constraint invitations_token_hash_key unique (token_hash),
  constraint invitations_member_fk foreign key (event_id, member_id)
    references public.event_members (event_id, id) on delete cascade,
  constraint invitations_invited_by_fk foreign key (event_id, invited_by)
    references public.event_members (event_id, id),
  constraint invitations_accepted_state check ((status = 'accepted') = (accepted_at is not null)),
  constraint invitations_expiry_after_creation check (expires_at > created_at)
);

create unique index invitations_one_pending_per_member on public.invitations (member_id) where status = 'pending';
create index invitations_event_id_idx on public.invitations (event_id);

-- ---------------------------------------------------------------------------
-- expense_categories: 11 defaults (spec §6.2) plus per-user custom ones.
-- ---------------------------------------------------------------------------

create table public.expense_categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  icon        text check (icon is null or icon ~ '^[a-z0-9-]{1,40}$'), -- a Lucide icon name
  is_default  boolean not null default false,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint expense_categories_default_has_no_owner check (not is_default or created_by is null)
);

create unique index expense_categories_default_name_key
  on public.expense_categories (lower(name)) where is_default;
create unique index expense_categories_custom_name_key
  on public.expense_categories (created_by, lower(name)) where not is_default;

insert into public.expense_categories (name, icon, is_default)
values
  ('Accommodation', 'bed-double', true),
  ('Transport', 'bus', true),
  ('Fuel', 'fuel', true),
  ('Food and Drinks', 'utensils', true),
  ('Tickets', 'ticket', true),
  ('Shopping', 'shopping-bag', true),
  ('Activities', 'mountain', true),
  ('Parking', 'circle-parking', true),
  ('Travel Booking', 'plane', true),
  ('Medical', 'stethoscope', true),
  ('Miscellaneous', 'shapes', true)
on conflict ((lower(name))) where is_default do nothing;

-- ---------------------------------------------------------------------------
-- expenses (+ payments, splits). Only approved expenses affect balances.
-- ---------------------------------------------------------------------------

create table public.expenses (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events (id) on delete cascade,
  title         text not null check (char_length(btrim(title)) between 1 and 120),
  description   text check (description is null or char_length(description) <= 2000),
  -- "Notes" is a field in spec §6.1 though not in the §11 list.
  notes         text check (notes is null or char_length(notes) <= 2000),
  amount        numeric(14, 2) not null check (amount > 0),
  category_id   uuid not null references public.expense_categories (id) on delete restrict,
  expense_date  date not null default current_date,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'voided')),
  submitted_by  uuid not null,
  approved_by   uuid,
  approved_at   timestamptz,
  -- Optimistic locking: updates use "where id = $1 and version = $2" and bump it.
  version       integer not null default 1 check (version >= 1),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint expenses_event_id_id_key unique (event_id, id),
  constraint expenses_submitted_by_fk foreign key (event_id, submitted_by)
    references public.event_members (event_id, id),
  constraint expenses_approved_by_fk foreign key (event_id, approved_by)
    references public.event_members (event_id, id),
  constraint expenses_approval_recorded check (
    status <> 'approved' or (approved_by is not null and approved_at is not null))
);

create index expenses_event_date_idx on public.expenses (event_id, expense_date desc);
create index expenses_event_status_idx on public.expenses (event_id, status);
create index expenses_submitted_by_idx on public.expenses (submitted_by);
create index expenses_category_id_idx on public.expenses (category_id);

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

create table public.expense_payments (
  id          uuid primary key default gen_random_uuid(),
  expense_id  uuid not null references public.expenses (id) on delete cascade,
  member_id   uuid not null references public.event_members (id),
  amount      numeric(14, 2) not null check (amount > 0),
  created_at  timestamptz not null default now(),
  constraint expense_payments_expense_member_key unique (expense_id, member_id)
);

create index expense_payments_member_id_idx on public.expense_payments (member_id);

create table public.expense_splits (
  id            uuid primary key default gen_random_uuid(),
  expense_id    uuid not null references public.expenses (id) on delete cascade,
  member_id     uuid not null references public.event_members (id),
  share_amount  numeric(14, 2) not null check (share_amount >= 0),
  split_type    text not null check (split_type in ('equal', 'custom', 'percentage', 'weighted')),
  percentage    numeric(5, 2) check (percentage is null or (percentage >= 0 and percentage <= 100)),
  weight        numeric(9, 3) check (weight is null or weight > 0),
  created_at    timestamptz not null default now(),
  constraint expense_splits_expense_member_key unique (expense_id, member_id),
  constraint expense_splits_percentage_required check (split_type <> 'percentage' or percentage is not null),
  constraint expense_splits_weight_required check (split_type <> 'weighted' or weight is not null)
);

create index expense_splits_member_id_idx on public.expense_splits (member_id);

-- A payer or sharer must be a member of the expense's own event.
create or replace function public.ensure_member_in_expense_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.expenses e
    join public.event_members m on m.event_id = e.event_id
    where e.id = new.expense_id
      and m.id = new.member_id
  ) then
    raise exception 'Member % is not part of the event of expense %', new.member_id, new.expense_id
      using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger expense_payments_member_in_event
  before insert or update of expense_id, member_id on public.expense_payments
  for each row execute function public.ensure_member_in_expense_event();

create trigger expense_splits_member_in_event
  before insert or update of expense_id, member_id on public.expense_splits
  for each row execute function public.ensure_member_in_expense_event();

-- Spec §7.6: total paid = sum of payer amounts = sum of shares = amount, or
-- the transaction is rejected. Checked at COMMIT (deferred), so an RPC can
-- insert the expense, payments and splits in any order within one transaction.
create or replace function public.assert_expense_balanced()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row         jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_expense_id  uuid := coalesce(v_row ->> 'expense_id', v_row ->> 'id')::uuid;
  v_amount      numeric(14, 2);
  v_paid        numeric;
  v_shared      numeric;
begin
  select e.amount into v_amount from public.expenses e where e.id = v_expense_id;
  if not found then
    return null; -- the expense itself was deleted
  end if;

  select coalesce(sum(p.amount), 0) into v_paid from public.expense_payments p where p.expense_id = v_expense_id;
  select coalesce(sum(s.share_amount), 0) into v_shared from public.expense_splits s where s.expense_id = v_expense_id;

  if v_paid <> v_amount or v_shared <> v_amount then
    raise exception 'Expense % does not balance: amount %, paid %, shared %', v_expense_id, v_amount, v_paid, v_shared
      using errcode = '23514';
  end if;
  return null;
end;
$$;

create constraint trigger expenses_balanced
  after insert or update on public.expenses
  deferrable initially deferred
  for each row execute function public.assert_expense_balanced();

create constraint trigger expense_payments_balanced
  after insert or update or delete on public.expense_payments
  deferrable initially deferred
  for each row execute function public.assert_expense_balanced();

create constraint trigger expense_splits_balanced
  after insert or update or delete on public.expense_splits
  deferrable initially deferred
  for each row execute function public.assert_expense_balanced();

-- ---------------------------------------------------------------------------
-- settlements: pending until the receiving member confirms (spec §9.4).
-- ---------------------------------------------------------------------------

create table public.settlements (
  id                uuid primary key default gen_random_uuid(),
  event_id          uuid not null references public.events (id) on delete cascade,
  from_member_id    uuid not null,
  to_member_id      uuid not null,
  amount            numeric(14, 2) not null check (amount > 0),
  status            text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  payment_method    text not null default 'cash' check (payment_method in ('cash', 'upi', 'bank_transfer', 'other')),
  reference_number  text check (reference_number is null or char_length(reference_number) <= 100),
  notes             text check (notes is null or char_length(notes) <= 1000),
  created_by        uuid not null,
  confirmed_by      uuid,
  paid_at           timestamptz not null default now(),
  confirmed_at      timestamptz,
  idempotency_key   uuid not null,
  created_at        timestamptz not null default now(),
  constraint settlements_from_member_fk foreign key (event_id, from_member_id)
    references public.event_members (event_id, id),
  constraint settlements_to_member_fk foreign key (event_id, to_member_id)
    references public.event_members (event_id, id),
  constraint settlements_created_by_fk foreign key (event_id, created_by)
    references public.event_members (event_id, id),
  constraint settlements_confirmed_by_fk foreign key (event_id, confirmed_by)
    references public.event_members (event_id, id),
  constraint settlements_distinct_members check (from_member_id <> to_member_id),
  constraint settlements_idempotency_key unique (event_id, idempotency_key),
  constraint settlements_confirmation_recorded check (
    status <> 'confirmed' or (confirmed_by is not null and confirmed_at is not null)),
  -- Only the member receiving the money confirms (or rejects) it.
  constraint settlements_reviewed_by_recipient check (confirmed_by is null or confirmed_by = to_member_id)
);

create index settlements_event_status_idx on public.settlements (event_id, status);
create index settlements_from_member_idx on public.settlements (from_member_id);
create index settlements_to_member_idx on public.settlements (to_member_id);

create table public.settlement_allocations (
  id             uuid primary key default gen_random_uuid(),
  settlement_id  uuid not null references public.settlements (id) on delete cascade,
  expense_id     uuid references public.expenses (id) on delete set null,
  amount         numeric(14, 2) not null check (amount > 0),
  created_at     timestamptz not null default now()
);

create index settlement_allocations_settlement_idx on public.settlement_allocations (settlement_id);
create index settlement_allocations_expense_idx on public.settlement_allocations (expense_id);

-- ---------------------------------------------------------------------------
-- attachments: receipts in the private expense-receipts bucket (migration 6).
-- Path: {event_id}/{expense_id}/{uuid}.{ext}. Decided: 5 MB limit.
-- ---------------------------------------------------------------------------

create table public.attachments (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events (id) on delete cascade,
  expense_id    uuid not null,
  uploaded_by   uuid not null,
  storage_path  text not null,
  file_name     text not null check (char_length(file_name) between 1 and 255),
  file_type     text not null check (file_type in ('image/jpeg', 'image/png', 'application/pdf')),
  file_size     integer not null check (file_size > 0 and file_size <= 5242880),
  created_at    timestamptz not null default now(),
  constraint attachments_storage_path_key unique (storage_path),
  constraint attachments_expense_fk foreign key (event_id, expense_id)
    references public.expenses (event_id, id) on delete cascade,
  constraint attachments_uploaded_by_fk foreign key (event_id, uploaded_by)
    references public.event_members (event_id, id),
  constraint attachments_path_format check (
    storage_path ~ ('^' || event_id::text || '/' || expense_id::text || '/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$'))
);

create index attachments_event_expense_idx on public.attachments (event_id, expense_id);

-- ---------------------------------------------------------------------------
-- expense_approvals, expense_revisions
-- ---------------------------------------------------------------------------

create table public.expense_approvals (
  id           uuid primary key default gen_random_uuid(),
  expense_id   uuid not null references public.expenses (id) on delete cascade,
  reviewer_id  uuid not null references public.event_members (id),
  decision     text not null check (decision in ('approved', 'rejected')),
  comments     text check (comments is null or char_length(comments) <= 1000),
  reviewed_at  timestamptz not null default now(),
  created_at   timestamptz not null default now()
);

create index expense_approvals_expense_idx on public.expense_approvals (expense_id);
create index expense_approvals_reviewer_idx on public.expense_approvals (reviewer_id);

create table public.expense_revisions (
  id               uuid primary key default gen_random_uuid(),
  expense_id       uuid not null references public.expenses (id) on delete cascade,
  revision_number  integer not null check (revision_number >= 1),
  previous_values  jsonb,
  new_values       jsonb not null,
  changed_by       uuid not null references public.event_members (id),
  created_at       timestamptz not null default now(),
  constraint expense_revisions_number_key unique (expense_id, revision_number)
);

create index expense_revisions_changed_by_idx on public.expense_revisions (changed_by);

-- ---------------------------------------------------------------------------
-- notifications (per user), audit_logs and event_activity (per event)
-- ---------------------------------------------------------------------------

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  event_id    uuid references public.events (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  message     text check (message is null or char_length(message) <= 2000),
  type        text not null check (type in (
                'event_invitation', 'invitation_accepted', 'participant_joined', 'expense_submitted',
                'expense_approved', 'expense_rejected', 'expense_updated', 'settlement_requested',
                'settlement_confirmed', 'settlement_rejected', 'event_completed')),
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);

create index notifications_user_feed_idx on public.notifications (user_id, is_read, created_at desc);
create index notifications_event_id_idx on public.notifications (event_id);

create table public.audit_logs (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events (id) on delete cascade,
  actor_id     uuid,
  action       text not null check (char_length(action) between 1 and 100),
  entity_type  text not null check (char_length(entity_type) between 1 and 50),
  entity_id    uuid,
  old_values   jsonb,
  new_values   jsonb,
  created_at   timestamptz not null default now(),
  constraint audit_logs_actor_fk foreign key (event_id, actor_id)
    references public.event_members (event_id, id)
);

create index audit_logs_event_created_idx on public.audit_logs (event_id, created_at desc);

create table public.event_activity (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references public.events (id) on delete cascade,
  actor_id       uuid,
  activity_type  text not null check (char_length(activity_type) between 1 and 100),
  description    text not null check (char_length(description) between 1 and 500),
  metadata       jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),
  constraint event_activity_actor_fk foreign key (event_id, actor_id)
    references public.event_members (event_id, id)
);

create index event_activity_event_created_idx on public.event_activity (event_id, created_at desc);

-- ---------------------------------------------------------------------------
-- user_devices (push subscriptions; optional enhancement, spec §17)
-- ---------------------------------------------------------------------------

create table public.user_devices (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  device_name        text check (device_name is null or char_length(device_name) <= 100),
  push_subscription  jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index user_devices_user_id_idx on public.user_devices (user_id);

create trigger user_devices_set_updated_at
  before update on public.user_devices
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- An event's currency can't change once it has expenses (amounts would be
-- reinterpreted). security definer so RLS can't hide existing expenses.
-- ---------------------------------------------------------------------------

create or replace function public.events_guard_currency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.currency is distinct from old.currency
     and exists (select 1 from public.expenses e where e.event_id = new.id) then
    raise exception 'The currency cannot change after expenses have been added' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger events_guard_currency
  before update of currency on public.events
  for each row execute function public.events_guard_currency();

revoke execute on function
  public.ensure_member_in_expense_event(),
  public.assert_expense_balanced(),
  public.events_guard_currency()
from public, anon, authenticated;
