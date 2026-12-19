-- EventSplit: initial collection and the event fund (INITIAL_COLLECTION_SPEC.md).
--
-- An organizer may ask every participant for an advance contribution
-- ("₹2,000 each before the trip"). The money collected forms the event fund,
-- which can then pay for expenses. Contributions are advance credit, never an
-- expense or income.
--
-- Tables
--   event_collection_settings  one row per event: on/off, fixed or custom, default amount, deadline, open/closed
--   member_contributions       one row per member: what they are expected to contribute
--   collection_payments        every payment received, one row each; reversed rows stay, marked reversed
--   event_funds                one fund per event, in the event's currency (events have one currency)
--   fund_transactions          the fund's append-only ledger: collection, reversal, refund, adjustment,
--                              expense, expense_return. The balance is always the sum of this ledger.
--
-- Expenses
--   expense_payments gains source = 'member' | 'fund'. A fund payment has no member: it credits nobody,
--   so the expense is counted once (its splits decide everybody's share; its payers decide who funded
--   it). A deferred trigger keeps the ledger in step with expenses: when a fund-paid expense is
--   approved, edited or voided it posts the difference ("expense" out or "expense_return" in), refuses
--   to take the fund below zero, and refuses fund spending approved by anyone but the organizer or an
--   admin.
--
-- Balances
--   net = contributed − returned + paid personally − share + settlements sent − settlements received
--   contributed = collection payments received (not reversed) + adjustments in
--   returned    = refunds (including money carried forward) + adjustments out
--   With these rules the members' nets always add up to the fund balance: the fund is the separate
--   account that holds the pooled cash. Settlement suggestions treat it as a counterparty.
--
-- Roles
--   Organizer: settings, expected amounts, payments, refunds, reversals, adjustments, close/reopen.
--   Admin:     records payments (single and quick entry), reads everything.
--   Participant: reads the collection summary and fund ledger (no references or receipts of others),
--                their own payments in full.
--
-- Every write is a security-definer RPC that locks the event's fund row, validates the amounts against
-- the stored state, writes the payment and its ledger row together, and logs to audit_logs and
-- event_activity. Each money-moving request carries a client-generated idempotency key, so a retry
-- returns the first result instead of recording twice.

-- ---------------------------------------------------------------------------
-- Expense payments can come from the event fund
-- ---------------------------------------------------------------------------

alter table public.expense_payments
  add column if not exists source text not null default 'member' check (source in ('member', 'fund'));

alter table public.expense_payments alter column member_id drop not null;

alter table public.expense_payments
  add constraint expense_payments_source_member check ((source = 'fund') = (member_id is null));

create unique index expense_payments_one_fund_payment on public.expense_payments (expense_id) where source = 'fund';

comment on column public.expense_payments.source is
  'member: paid personally by member_id. fund: paid from the event fund (member_id is null).';

-- A payer or sharer must be a member of the expense's own event (fund payments have no member).
create or replace function public.ensure_member_in_expense_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.member_id is null then
    return new;
  end if;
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

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.event_collection_settings (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null references public.events (id) on delete cascade,
  enabled          boolean not null default true,
  collection_type  text not null default 'fixed' check (collection_type in ('fixed', 'custom')),
  default_amount   numeric(14, 2) not null check (default_amount > 0),
  deadline         date,
  status           text not null default 'active' check (status in ('active', 'closed')),
  created_by       uuid,
  closed_by        uuid,
  closed_at        timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint event_collection_settings_event_key unique (event_id),
  constraint event_collection_settings_created_by_fk foreign key (event_id, created_by)
    references public.event_members (event_id, id),
  constraint event_collection_settings_closed_by_fk foreign key (event_id, closed_by)
    references public.event_members (event_id, id),
  constraint event_collection_settings_closed_state check ((status = 'closed') = (closed_at is not null))
);

create trigger event_collection_settings_set_updated_at
  before update on public.event_collection_settings
  for each row execute function public.set_updated_at();

create table public.member_contributions (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null references public.events (id) on delete cascade,
  member_id        uuid not null,
  expected_amount  numeric(14, 2) not null check (expected_amount >= 0),
  -- true once the organizer set this member's amount by hand; the default no longer applies to them.
  is_custom        boolean not null default false,
  updated_by       uuid,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint member_contributions_event_member_key unique (event_id, member_id),
  constraint member_contributions_member_fk foreign key (event_id, member_id)
    references public.event_members (event_id, id),
  constraint member_contributions_updated_by_fk foreign key (event_id, updated_by)
    references public.event_members (event_id, id)
);

create index member_contributions_member_idx on public.member_contributions (member_id);

create trigger member_contributions_set_updated_at
  before update on public.member_contributions
  for each row execute function public.set_updated_at();

create table public.collection_payments (
  id                uuid primary key default gen_random_uuid(),
  event_id          uuid not null references public.events (id) on delete cascade,
  member_id         uuid not null,
  amount            numeric(14, 2) not null check (amount > 0),
  payment_method    text not null check (payment_method in ('cash', 'upi', 'bank_transfer', 'other')),
  reference_number  text check (reference_number is null or char_length(reference_number) <= 100),
  payment_date      date not null,
  notes             text check (notes is null or char_length(notes) <= 1000),
  status            text not null default 'received' check (status in ('received', 'reversed')),
  recorded_by       uuid not null,
  reversed_by       uuid,
  reversed_at       timestamptz,
  reversal_reason   text check (reversal_reason is null or char_length(reversal_reason) <= 500),
  receipt_path      text,
  idempotency_key   uuid not null,
  created_at        timestamptz not null default now(),
  constraint collection_payments_member_fk foreign key (event_id, member_id)
    references public.event_members (event_id, id),
  constraint collection_payments_recorded_by_fk foreign key (event_id, recorded_by)
    references public.event_members (event_id, id),
  constraint collection_payments_reversed_by_fk foreign key (event_id, reversed_by)
    references public.event_members (event_id, id),
  constraint collection_payments_idempotency_key unique (event_id, idempotency_key),
  constraint collection_payments_reversal_recorded check (
    (status = 'reversed') = (reversed_at is not null and reversed_by is not null and reversal_reason is not null)),
  constraint collection_payments_receipt_path_format check (
    receipt_path is null
    or receipt_path ~ ('^' || event_id::text || '/' || id::text || '/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$'))
);

create index collection_payments_event_member_idx on public.collection_payments (event_id, member_id);
create index collection_payments_member_idx on public.collection_payments (member_id);
create index collection_payments_event_date_idx on public.collection_payments (event_id, payment_date desc);

create table public.event_funds (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  currency    text not null check (currency ~ '^[A-Z]{3}$'),
  created_at  timestamptz not null default now(),
  constraint event_funds_event_key unique (event_id)
);

create table public.fund_transactions (
  id                     uuid primary key default gen_random_uuid(),
  event_id               uuid not null references public.events (id) on delete cascade,
  event_fund_id          uuid not null references public.event_funds (id) on delete cascade,
  transaction_type       text not null check (transaction_type in (
                           'collection', 'reversal', 'refund', 'adjustment', 'expense', 'expense_return')),
  direction              text not null check (direction in ('in', 'out')),
  amount                 numeric(14, 2) not null check (amount > 0),
  member_id              uuid,
  collection_payment_id  uuid references public.collection_payments (id) on delete cascade,
  expense_id             uuid references public.expenses (id) on delete cascade,
  payment_method         text check (payment_method is null
                           or payment_method in ('cash', 'upi', 'bank_transfer', 'other', 'carried_forward')),
  reference_number       text check (reference_number is null or char_length(reference_number) <= 100),
  description            text not null check (char_length(description) between 1 and 500),
  notes                  text check (notes is null or char_length(notes) <= 1000),
  transaction_date       date not null default current_date,
  recorded_by            uuid,
  idempotency_key        uuid,
  created_at             timestamptz not null default now(),
  constraint fund_transactions_member_fk foreign key (event_id, member_id)
    references public.event_members (event_id, id),
  constraint fund_transactions_recorded_by_fk foreign key (event_id, recorded_by)
    references public.event_members (event_id, id),
  constraint fund_transactions_idempotency_key unique (event_id, idempotency_key),
  constraint fund_transactions_shape check (case transaction_type
    when 'collection' then direction = 'in' and collection_payment_id is not null and member_id is not null
    when 'reversal' then direction = 'out' and collection_payment_id is not null and member_id is not null
    when 'refund' then direction = 'out' and member_id is not null and payment_method is not null
    when 'adjustment' then member_id is not null and notes is not null
    when 'expense' then direction = 'out' and expense_id is not null
    when 'expense_return' then direction = 'in' and expense_id is not null
  end)
);

-- One ledger row per payment received and at most one reversal of it.
create unique index fund_transactions_one_collection
  on public.fund_transactions (collection_payment_id) where transaction_type = 'collection';
create unique index fund_transactions_one_reversal
  on public.fund_transactions (collection_payment_id) where transaction_type = 'reversal';
create index fund_transactions_event_created_idx on public.fund_transactions (event_id, created_at);
create index fund_transactions_member_idx on public.fund_transactions (member_id) where member_id is not null;
create index fund_transactions_expense_idx on public.fund_transactions (expense_id) where expense_id is not null;

comment on table public.fund_transactions is
  'Append-only ledger of the event fund. Never updated or deleted except when the whole event is deleted.';

-- ---------------------------------------------------------------------------
-- Row level security: reads only. Every write goes through the RPCs below.
-- ---------------------------------------------------------------------------

revoke all on table
  public.event_collection_settings, public.member_contributions, public.collection_payments,
  public.event_funds, public.fund_transactions
from anon, authenticated;

grant select on table
  public.event_collection_settings, public.member_contributions, public.collection_payments,
  public.event_funds, public.fund_transactions
to authenticated;

grant all on table
  public.event_collection_settings, public.member_contributions, public.collection_payments,
  public.event_funds, public.fund_transactions
to service_role;

alter table public.event_collection_settings enable row level security;
alter table public.member_contributions enable row level security;
alter table public.collection_payments enable row level security;
alter table public.event_funds enable row level security;
alter table public.fund_transactions enable row level security;

create policy "event_collection_settings: members read"
  on public.event_collection_settings for select to authenticated
  using (private.is_event_member(event_id));

create policy "member_contributions: members read"
  on public.member_contributions for select to authenticated
  using (private.is_event_member(event_id));

create policy "event_funds: members read"
  on public.event_funds for select to authenticated
  using (private.is_event_member(event_id));

-- Payment rows carry references, notes and receipts: managers see all of them,
-- everybody else only their own.
create policy "collection_payments: managers or own"
  on public.collection_payments for select to authenticated
  using (private.can_manage_event(event_id) or member_id = private.current_member_id(event_id));

create policy "fund_transactions: managers or own"
  on public.fund_transactions for select to authenticated
  using (private.can_manage_event(event_id) or member_id = private.current_member_id(event_id));

-- ---------------------------------------------------------------------------
-- Receipts for collection payments: private bucket,
-- {event_id}/{collection_payment_id}/{uuid}.{ext}, 5 MB, JPEG/PNG/PDF.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('collection-receipts', 'collection-receipts', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- The payment lookup runs under the caller's RLS: managers find every payment, others only their own.
create policy "collection receipts: managers or the payer read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'collection-receipts'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$'
    and exists (
      select 1 from public.collection_payments cp
      where cp.id = ((storage.foldername(name))[2])::uuid
        and cp.event_id = ((storage.foldername(name))[1])::uuid
    )
  );

create policy "collection receipts: managers upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'collection-receipts'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$'
    and private.can_manage_event(((storage.foldername(name))[1])::uuid)
    and exists (
      select 1 from public.collection_payments cp
      where cp.id = ((storage.foldername(name))[2])::uuid
        and cp.event_id = ((storage.foldername(name))[1])::uuid
    )
  );

create policy "collection receipts: managers remove unreferenced"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'collection-receipts'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$'
    and private.can_manage_event(((storage.foldername(name))[1])::uuid)
    and not exists (select 1 from public.collection_payments cp where cp.receipt_path = name)
  );

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- The fund's balance: the sum of its ledger.
create or replace function private.fund_balance(p_event_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(case t.direction when 'in' then t.amount else -t.amount end), 0)
  from public.fund_transactions t
  where t.event_id = p_event_id
$$;

-- Per member: what was contributed to and returned from the fund.
create or replace function private.member_fund_positions(p_event_id uuid)
returns table (member_id uuid, collected numeric, refunded numeric, adjusted_in numeric, adjusted_out numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with collected as (
    select cp.member_id, sum(cp.amount) as amount
    from public.collection_payments cp
    where cp.event_id = p_event_id and cp.status = 'received'
    group by cp.member_id
  ),
  ledger as (
    select t.member_id,
           sum(t.amount) filter (where t.transaction_type = 'refund') as refunded,
           sum(t.amount) filter (where t.transaction_type = 'adjustment' and t.direction = 'in') as adjusted_in,
           sum(t.amount) filter (where t.transaction_type = 'adjustment' and t.direction = 'out') as adjusted_out
    from public.fund_transactions t
    where t.event_id = p_event_id and t.member_id is not null
    group by t.member_id
  )
  select em.id,
         coalesce(c.amount, 0),
         coalesce(l.refunded, 0),
         coalesce(l.adjusted_in, 0),
         coalesce(l.adjusted_out, 0)
  from public.event_members em
  left join collected c on c.member_id = em.id
  left join ledger l on l.member_id = em.id
  where em.event_id = p_event_id
$$;

-- Readable label of a payment method, for activity text.
create or replace function private.method_label(p_method text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_method
    when 'cash' then 'cash' when 'upi' then 'UPI' when 'bank_transfer' then 'bank transfer'
    when 'carried_forward' then 'carried forward' else 'other'
  end
$$;

-- Checks the caller may run a collection operation and returns the event.
-- p_roles: who may do it. The event must accept changes and not be completed.
create or replace function private.collection_event(p_event_id uuid, p_roles text[], p_doing text)
returns public.events
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  if (select auth.uid()) is null or private.current_member_id(p_event_id) is null then
    raise exception 'Only members of this event can %', p_doing using errcode = '42501';
  end if;
  if not private.has_event_role(p_event_id, p_roles) then
    raise exception 'Only the %', case when 'admin' = any (p_roles) then 'organizer or an admin' else 'organizer' end
      || ' can ' || p_doing using errcode = '42501';
  end if;
  v_event := private.writable_event(p_event_id);
  if v_event.status = 'completed' then
    raise exception 'This event is completed. Reopen it to change the event fund' using errcode = 'P0001';
  end if;
  return v_event;
end;
$$;

-- The event's collection settings; raises unless the collection is on (and open, when p_open).
create or replace function private.active_collection(p_event_id uuid, p_open boolean)
returns public.event_collection_settings
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_settings public.event_collection_settings;
begin
  select * into v_settings from public.event_collection_settings s where s.event_id = p_event_id;
  if not found or not v_settings.enabled then
    raise exception 'The initial collection isn''t turned on for this event' using errcode = 'P0001';
  end if;
  if p_open and v_settings.status = 'closed' then
    raise exception 'The collection is closed. Reopen it to record more payments' using errcode = 'P0001';
  end if;
  return v_settings;
end;
$$;

-- Locks the event's fund row (serialises every change to the fund) and returns it.
create or replace function private.lock_fund(p_event_id uuid)
returns public.event_funds
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fund public.event_funds;
begin
  select * into v_fund from public.event_funds f where f.event_id = p_event_id for update;
  if not found then
    raise exception 'This event has no event fund. Turn on the initial collection first' using errcode = 'P0001';
  end if;
  return v_fund;
end;
$$;

-- A date for a payment: today if missing, never in the future.
create or replace function private.payment_day(p_date date)
returns date
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_date is not null and p_date > current_date + 1 then
    raise exception 'The date can''t be in the future' using errcode = 'P0001';
  end if;
  return coalesce(p_date, current_date);
end;
$$;

-- Creates missing contribution rows for current members at the default amount.
create or replace function private.ensure_contributions(p_event_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.member_contributions (event_id, member_id, expected_amount)
  select em.event_id, em.id, s.default_amount
  from public.event_members em
  join public.event_collection_settings s on s.event_id = em.event_id and s.enabled
  where em.event_id = p_event_id and em.status in ('invited', 'active')
  on conflict (event_id, member_id) do nothing;
$$;

-- Applies collection settings (shared by setup_event_collection and create_event_with_collection).
create or replace function private.apply_collection_settings(
  p_event public.events, p_actor uuid, p_enabled boolean, p_collection_type text,
  p_default_amount numeric, p_deadline date
)
returns public.event_collection_settings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old      public.event_collection_settings;
  v_new      public.event_collection_settings;
  v_amount   numeric;
  v_too_much text;
begin
  select * into v_old from public.event_collection_settings s where s.event_id = p_event.id for update;

  if not coalesce(p_enabled, false) then
    if not found then
      return null;
    end if;
    if exists (select 1 from public.collection_payments cp where cp.event_id = p_event.id)
       or exists (select 1 from public.fund_transactions t where t.event_id = p_event.id)
       or exists (select 1 from public.expense_payments p join public.expenses e on e.id = p.expense_id
                  where e.event_id = p_event.id and p.source = 'fund') then
      raise exception 'Money has already been recorded in the event fund. Close the collection instead of turning it off'
        using errcode = 'P0001';
    end if;
    delete from public.member_contributions c where c.event_id = p_event.id;
    delete from public.event_collection_settings s where s.event_id = p_event.id;
    delete from public.event_funds f where f.event_id = p_event.id;
    perform private.log_event_change(
      p_event.id, p_actor, 'collection.disabled', 'event', p_event.id, to_jsonb(v_old) - 'id', null,
      'collection_settings_updated', private.member_name(p_actor) || ' turned the initial collection off');
    return null;
  end if;

  if found and v_old.status = 'closed' then
    raise exception 'The collection is closed. Reopen it to change the settings' using errcode = 'P0001';
  end if;
  if p_collection_type is null or p_collection_type not in ('fixed', 'custom') then
    raise exception 'Choose a fixed or a custom amount per participant' using errcode = 'P0001';
  end if;
  v_amount := private.money_value(p_default_amount::text, 'The contribution per participant');

  -- Members who already paid more than the new default (and still follow the default).
  select string_agg(private.member_name(c.member_id), ', ') into v_too_much
  from public.member_contributions c
  join private.member_fund_positions(p_event.id) f on f.member_id = c.member_id
  where c.event_id = p_event.id and not c.is_custom and f.collected > v_amount;
  if v_too_much is not null then
    raise exception 'Already paid more than %: %. Choose a higher amount or set their amounts individually',
      private.money_label(v_amount, p_event.currency), v_too_much using errcode = 'P0001';
  end if;

  insert into public.event_collection_settings (event_id, enabled, collection_type, default_amount, deadline, created_by)
  values (p_event.id, true, p_collection_type, v_amount, p_deadline, p_actor)
  on conflict (event_id) do update
  set enabled = true,
      collection_type = excluded.collection_type,
      default_amount = excluded.default_amount,
      deadline = excluded.deadline
  returning * into v_new;

  insert into public.event_funds (event_id, currency) values (p_event.id, p_event.currency)
  on conflict (event_id) do nothing;

  update public.member_contributions c
  set expected_amount = v_amount, updated_by = p_actor
  where c.event_id = p_event.id and not c.is_custom and c.expected_amount <> v_amount;

  perform private.ensure_contributions(p_event.id);

  if v_old.id is null
     or (to_jsonb(v_old) - array['updated_at', 'created_at']) is distinct from (to_jsonb(v_new) - array['updated_at', 'created_at']) then
    perform private.log_event_change(
      p_event.id, p_actor,
      case when v_old.id is null then 'collection.enabled' else 'collection.settings_updated' end,
      'event', p_event.id,
      case when v_old.id is null then null else to_jsonb(v_old) - array['id', 'created_at', 'updated_at'] end,
      to_jsonb(v_new) - array['id', 'created_at', 'updated_at'],
      'collection_settings_updated',
      private.member_name(p_actor)
        || case when v_old.id is null then ' set an initial collection of ' else ' set the contribution to ' end
        || private.money_label(v_amount, p_event.currency) || ' per participant'
        || coalesce(', due ' || to_char(p_deadline, 'FMDD Mon YYYY'), '')
    );
  end if;
  return v_new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Keep contributions in step with members
-- ---------------------------------------------------------------------------

create or replace function private.member_contribution_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('invited', 'active') then
    insert into public.member_contributions (event_id, member_id, expected_amount)
    select new.event_id, new.id, s.default_amount
    from public.event_collection_settings s
    where s.event_id = new.event_id and s.enabled
    on conflict (event_id, member_id) do nothing;
  end if;
  return null;
end;
$$;

create trigger event_members_contribution
  after insert or update of status on public.event_members
  for each row execute function private.member_contribution_trigger();

-- ---------------------------------------------------------------------------
-- Keep the ledger in step with fund-paid expenses (deferred, at commit)
-- ---------------------------------------------------------------------------

create or replace function private.sync_fund_expense(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expense public.expenses;
  v_fund    public.event_funds;
  v_target  numeric;
  v_posted  numeric;
  v_delta   numeric;
  v_balance numeric;
begin
  select * into v_expense from public.expenses e where e.id = p_expense_id;
  if not found then
    return; -- deleted with its event
  end if;

  select coalesce(sum(p.amount), 0) into v_target
  from public.expense_payments p where p.expense_id = p_expense_id and p.source = 'fund';
  if v_expense.status <> 'approved' then
    v_target := 0;
  end if;

  select * into v_fund from public.event_funds f where f.event_id = v_expense.event_id for update;
  if not found then
    if v_target > 0 then
      raise exception 'This event has no event fund. Turn on the initial collection first' using errcode = 'P0001';
    end if;
    return;
  end if;

  select coalesce(sum(case t.transaction_type when 'expense' then t.amount else -t.amount end), 0) into v_posted
  from public.fund_transactions t
  where t.expense_id = p_expense_id and t.transaction_type in ('expense', 'expense_return');

  v_delta := v_target - v_posted;
  if v_delta = 0 then
    return;
  end if;

  if v_delta > 0 and not private.has_event_role(v_expense.event_id, array['organizer', 'admin']) then
    raise exception 'Only the organizer or an admin can spend from the event fund. Submit it for approval instead'
      using errcode = '42501';
  end if;

  insert into public.fund_transactions (
    event_id, event_fund_id, transaction_type, direction, amount, expense_id, description, transaction_date, recorded_by
  ) values (
    v_expense.event_id, v_fund.id,
    case when v_delta > 0 then 'expense' else 'expense_return' end,
    case when v_delta > 0 then 'out' else 'in' end,
    abs(v_delta), v_expense.id,
    left(case
      when v_delta < 0 and v_expense.status = 'voided' then 'Voided: ' || v_expense.title
      when v_delta < 0 and v_expense.status <> 'approved' then 'Back to review: ' || v_expense.title
      when v_delta < 0 then 'Edited: ' || v_expense.title
      when v_posted > 0 then 'Edited: ' || v_expense.title
      else v_expense.title
    end, 500),
    case when v_delta > 0 then v_expense.expense_date else current_date end,
    private.current_member_id(v_expense.event_id)
  );

  if v_delta > 0 then
    v_balance := private.fund_balance(v_expense.event_id);
    if v_balance < 0 then
      raise exception 'Not enough money in the event fund: it has % for “%” (%)',
        private.money_label(v_balance + v_delta, v_fund.currency), v_expense.title,
        private.money_label(v_delta, v_fund.currency) using errcode = 'P0001';
    end if;
  end if;
end;
$$;

create or replace function private.fund_expense_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  perform private.sync_fund_expense(coalesce(v_row ->> 'expense_id', v_row ->> 'id')::uuid);
  return null;
end;
$$;

create constraint trigger expenses_sync_fund
  after insert or update on public.expenses
  deferrable initially deferred
  for each row execute function private.fund_expense_trigger();

create constraint trigger expense_payments_sync_fund
  after insert or update or delete on public.expense_payments
  deferrable initially deferred
  for each row execute function private.fund_expense_trigger();

-- ---------------------------------------------------------------------------
-- Event guards: the currency is fixed once the fund holds money, and an event
-- with money left in its fund can't be completed (spec rule 12).
-- ---------------------------------------------------------------------------

create or replace function private.events_guard_fund()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance numeric;
begin
  if new.currency is distinct from old.currency then
    if exists (select 1 from public.fund_transactions t where t.event_id = new.id)
       or exists (select 1 from public.collection_payments cp where cp.event_id = new.id) then
      raise exception 'The currency cannot change after money has been collected' using errcode = 'P0001';
    end if;
    update public.event_funds f set currency = new.currency where f.event_id = new.id;
  end if;

  if new.status = 'completed' and old.status <> 'completed'
     and exists (select 1 from public.event_funds f where f.event_id = new.id) then
    v_balance := private.fund_balance(new.id);
    if v_balance <> 0 then
      raise exception 'The event fund still holds %. Refund it or carry it forward before completing the event',
        private.money_label(v_balance, new.currency) using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create trigger events_guard_fund
  before update of currency, status on public.events
  for each row execute function private.events_guard_fund();

-- ---------------------------------------------------------------------------
-- Expenses: payers may include the event fund. Same rules as before, plus:
--   { "source": "fund", "amount": "1000.00" }  at most once, only when the event has a fund.
-- ---------------------------------------------------------------------------

create or replace function private.expense_snapshot(p_expense_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'title', e.title,
    'amount', e.amount,
    'category_id', e.category_id,
    'expense_date', e.expense_date,
    'description', e.description,
    'notes', e.notes,
    'status', e.status,
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object('member_id', p.member_id, 'source', p.source, 'amount', p.amount)
                       order by p.source, p.member_id)
      from public.expense_payments p where p.expense_id = e.id), '[]'::jsonb),
    'splits', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'member_id', s.member_id, 'share_amount', s.share_amount, 'split_type', s.split_type,
               'percentage', s.percentage, 'weight', s.weight)) order by s.member_id)
      from public.expense_splits s where s.expense_id = e.id), '[]'::jsonb)
  )
  from public.expenses e
  where e.id = p_expense_id
$$;

create or replace function private.write_expense_lines(
  p_expense_id uuid, p_amount numeric, p_payments jsonb, p_split_type text, p_splits jsonb, p_allowed uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row       jsonb;
  v_member    uuid;
  v_seen      uuid[] := '{}';
  v_value     numeric;
  v_total     numeric := 0;
  v_parts     jsonb := '[]'::jsonb;
  v_custom    jsonb := '[]'::jsonb;
  v_source    text;
  v_has_fund  boolean := false;
begin
  -- Payers ------------------------------------------------------------------
  if p_payments is null or jsonb_typeof(p_payments) <> 'array' or jsonb_array_length(p_payments) = 0 then
    raise exception 'Add at least one payer' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_payments) > 100 then
    raise exception 'Too many payers' using errcode = 'P0001';
  end if;
  for v_row in select * from jsonb_array_elements(p_payments) loop
    v_source := coalesce(v_row ->> 'source', 'member');
    if v_source not in ('member', 'fund') then
      raise exception 'A payer is a member or the event fund' using errcode = 'P0001';
    end if;
    if v_source = 'fund' then
      if v_has_fund then
        raise exception 'The event fund is listed as a payer more than once' using errcode = 'P0001';
      end if;
      v_has_fund := true;
      if not exists (
        select 1 from public.event_funds f join public.expenses e on e.event_id = f.event_id where e.id = p_expense_id
      ) then
        raise exception 'This event has no event fund. Turn on the initial collection to pay from it' using errcode = 'P0001';
      end if;
    else
      begin
        v_member := (v_row ->> 'member_id')::uuid;
      exception when others then
        raise exception 'Each payer needs a member' using errcode = 'P0001';
      end;
      if v_member is null or not (v_member = any (p_allowed)) then
        raise exception 'Every payer must be part of this event' using errcode = 'P0001';
      end if;
      if v_member = any (v_seen) then
        raise exception '% is listed as a payer more than once', private.member_name(v_member) using errcode = 'P0001';
      end if;
      v_seen := v_seen || v_member;
    end if;
    v_value := private.money_value(v_row ->> 'amount', 'Each payment');
    v_total := v_total + v_value;
  end loop;
  if v_total <> p_amount then
    raise exception 'Payers cover %, but the expense is %', private.money_label(v_total, null), private.money_label(p_amount, null) using errcode = 'P0001';
  end if;

  -- Sharers -----------------------------------------------------------------
  if p_split_type is null or p_split_type not in ('equal', 'custom', 'percentage', 'weighted') then
    raise exception 'Choose how to split: equal, custom, percentage or weighted' using errcode = 'P0001';
  end if;
  if p_splits is null or jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'Select at least one participant' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_splits) > 100 then
    raise exception 'Too many participants' using errcode = 'P0001';
  end if;

  v_seen := '{}';
  v_total := 0;
  for v_row in select * from jsonb_array_elements(p_splits) loop
    begin
      v_member := (v_row ->> 'member_id')::uuid;
    exception when others then
      raise exception 'Each participant needs a member' using errcode = 'P0001';
    end;
    if v_member is null or not (v_member = any (p_allowed)) then
      raise exception 'Every participant must be part of this event' using errcode = 'P0001';
    end if;
    if v_member = any (v_seen) then
      raise exception '% is selected more than once', private.member_name(v_member) using errcode = 'P0001';
    end if;
    v_seen := v_seen || v_member;

    case p_split_type
      when 'equal' then
        v_parts := v_parts || jsonb_build_object('member_id', v_member, 'units', 1, 'percentage', null, 'weight', null);
      when 'custom' then
        v_value := private.money_value(v_row ->> 'share_amount', 'Each share', true);
        v_total := v_total + v_value;
        v_custom := v_custom || jsonb_build_object('member_id', v_member, 'share', v_value);
      when 'percentage' then
        if coalesce(v_row ->> 'percentage', '') !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' then
          raise exception 'Percentages can have at most 2 decimal places' using errcode = 'P0001';
        end if;
        v_value := (v_row ->> 'percentage')::numeric;
        if v_value <= 0 or v_value > 100 then
          raise exception 'Each percentage must be more than 0 and at most 100' using errcode = 'P0001';
        end if;
        v_total := v_total + v_value;
        v_parts := v_parts || jsonb_build_object('member_id', v_member, 'units', (v_value * 100)::bigint,
                                                 'percentage', v_value, 'weight', null);
      when 'weighted' then
        if coalesce(v_row ->> 'weight', '') !~ '^[0-9]{1,6}(\.[0-9]{1,3})?$' then
          raise exception 'Weights can have at most 3 decimal places' using errcode = 'P0001';
        end if;
        v_value := (v_row ->> 'weight')::numeric;
        if v_value <= 0 then
          raise exception 'Each weight must be greater than zero' using errcode = 'P0001';
        end if;
        v_parts := v_parts || jsonb_build_object('member_id', v_member, 'units', (v_value * 1000)::bigint,
                                                 'percentage', null, 'weight', v_value);
    end case;
  end loop;

  if p_split_type = 'custom' and v_total <> p_amount then
    raise exception 'Shares add up to %, but the expense is %', private.money_label(v_total, null), private.money_label(p_amount, null) using errcode = 'P0001';
  end if;
  if p_split_type = 'percentage' and v_total <> 100 then
    raise exception using message = format('Percentages add up to %s%%, not 100%%', v_total), errcode = 'P0001';
  end if;

  -- Replace the lines ---------------------------------------------------------
  delete from public.expense_payments p where p.expense_id = p_expense_id;
  delete from public.expense_splits s where s.expense_id = p_expense_id;

  insert into public.expense_payments (expense_id, member_id, amount, source)
  select p_expense_id,
         case when coalesce(e ->> 'source', 'member') = 'fund' then null else (e ->> 'member_id')::uuid end,
         btrim(e ->> 'amount')::numeric,
         coalesce(e ->> 'source', 'member')
  from jsonb_array_elements(p_payments) e;

  if p_split_type = 'custom' then
    insert into public.expense_splits (expense_id, member_id, share_amount, split_type)
    select p_expense_id, (e ->> 'member_id')::uuid, (e ->> 'share')::numeric, 'custom'
    from jsonb_array_elements(v_custom) e;
  else
    insert into public.expense_splits (expense_id, member_id, share_amount, split_type, percentage, weight)
    select p_expense_id, a.member_id, a.share, p_split_type,
           (e ->> 'percentage')::numeric, (e ->> 'weight')::numeric
    from private.allocate_shares(p_amount, v_parts) a
    join jsonb_array_elements(v_parts) e on (e ->> 'member_id')::uuid = a.member_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Balances, now with contributions and the fund
-- ---------------------------------------------------------------------------

drop function if exists public.get_event_balances(uuid);
drop function if exists private.event_balances(uuid);

create function private.event_balances(p_event_id uuid)
returns table (
  member_id uuid, paid numeric, share numeric, sent numeric, received numeric,
  pending_out numeric, pending_in numeric, net numeric, contributed numeric, returned numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with members as (
    select em.id from public.event_members em where em.event_id = p_event_id
  ),
  paid as (
    select p.member_id, sum(p.amount) as amount
    from public.expense_payments p
    join public.expenses e on e.id = p.expense_id
    where e.event_id = p_event_id and e.status = 'approved' and p.source = 'member'
    group by p.member_id
  ),
  shared as (
    select s.member_id, sum(s.share_amount) as amount
    from public.expense_splits s
    join public.expenses e on e.id = s.expense_id
    where e.event_id = p_event_id and e.status = 'approved'
    group by s.member_id
  ),
  sent as (
    select st.from_member_id as member_id,
           sum(st.amount) filter (where st.status = 'confirmed') as confirmed,
           sum(st.amount) filter (where st.status = 'pending') as pending
    from public.settlements st
    where st.event_id = p_event_id
    group by st.from_member_id
  ),
  received as (
    select st.to_member_id as member_id,
           sum(st.amount) filter (where st.status = 'confirmed') as confirmed,
           sum(st.amount) filter (where st.status = 'pending') as pending
    from public.settlements st
    where st.event_id = p_event_id
    group by st.to_member_id
  ),
  fund as (
    select f.member_id, f.collected + f.adjusted_in as contributed, f.refunded + f.adjusted_out as returned
    from private.member_fund_positions(p_event_id) f
  )
  select m.id,
         coalesce(pd.amount, 0),
         coalesce(sh.amount, 0),
         coalesce(se.confirmed, 0),
         coalesce(re.confirmed, 0),
         coalesce(se.pending, 0),
         coalesce(re.pending, 0),
         coalesce(fu.contributed, 0) - coalesce(fu.returned, 0)
           + coalesce(pd.amount, 0) - coalesce(sh.amount, 0) + coalesce(se.confirmed, 0) - coalesce(re.confirmed, 0),
         coalesce(fu.contributed, 0),
         coalesce(fu.returned, 0)
  from members m
  left join paid pd on pd.member_id = m.id
  left join shared sh on sh.member_id = m.id
  left join sent se on se.member_id = m.id
  left join received re on re.member_id = m.id
  left join fund fu on fu.member_id = m.id
$$;

-- Every member with their balance (spec §8, plus contributions). Members only.
create function public.get_event_balances(p_event_id uuid)
returns table (
  member_id uuid, display_name text, role text, status text, has_account boolean,
  paid numeric, share numeric, sent numeric, received numeric,
  pending_out numeric, pending_in numeric, net numeric, contributed numeric, returned numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_event_member(p_event_id) then
    raise exception 'Only members of this event can see its balances' using errcode = '42501';
  end if;
  return query
  select b.member_id, em.display_name, em.role, em.status,
         (em.user_id is not null and em.status = 'active'),
         b.paid, b.share, b.sent, b.received, b.pending_out, b.pending_in, b.net, b.contributed, b.returned
  from private.event_balances(p_event_id) b
  join public.event_members em on em.id = b.member_id
  order by b.net desc, em.display_name;
end;
$$;

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------

-- Turns the collection on or off and sets the amounts. Organizer only.
create or replace function public.setup_event_collection(
  p_event_id        uuid,
  p_enabled         boolean,
  p_collection_type text default 'fixed',
  p_default_amount  numeric default null,
  p_deadline        date default null
)
returns public.event_collection_settings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  v_event := private.collection_event(p_event_id, array['organizer'], 'set up the initial collection');
  return private.apply_collection_settings(
    v_event, private.current_member_id(p_event_id), p_enabled, p_collection_type, p_default_amount, p_deadline);
end;
$$;

-- create_event plus collection settings, in one transaction. p_collection:
-- { "enabled": true, "collection_type": "fixed", "default_amount": "2000", "deadline": "2027-01-10" }.
-- A retry with the same request id returns the event without changing its settings.
create or replace function public.create_event_with_collection(
  p_name                     text,
  p_start_date               date,
  p_collection               jsonb,
  p_event_type               text default 'other',
  p_description              text default null,
  p_location                 text default null,
  p_end_date                 date default null,
  p_currency                 text default 'INR',
  p_budget                   numeric default null,
  p_require_expense_approval boolean default true,
  p_status                   text default 'draft',
  p_request_id               uuid default null
)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event   public.events;
  v_amount  text := p_collection ->> 'default_amount';
  v_deadline date;
begin
  v_event := public.create_event(
    p_name => p_name, p_start_date => p_start_date, p_event_type => p_event_type, p_description => p_description,
    p_location => p_location, p_end_date => p_end_date, p_currency => p_currency, p_budget => p_budget,
    p_require_expense_approval => p_require_expense_approval, p_status => p_status, p_request_id => p_request_id);

  if coalesce((p_collection ->> 'enabled')::boolean, false)
     and not exists (select 1 from public.event_collection_settings s where s.event_id = v_event.id) then
    begin
      v_deadline := nullif(p_collection ->> 'deadline', '')::date;
    exception when others then
      raise exception 'The collection deadline isn''t a date' using errcode = 'P0001';
    end;
    perform private.apply_collection_settings(
      v_event, private.current_member_id(v_event.id), true, p_collection ->> 'collection_type',
      private.money_value(v_amount, 'The contribution per participant'), v_deadline);
  end if;
  return v_event;
end;
$$;

-- Sets one member's expected contribution, or (p_expected_amount null) puts them back on the default.
create or replace function public.update_member_contribution(p_member_id uuid, p_expected_amount numeric)
returns public.member_contributions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id  uuid;
  v_event     public.events;
  v_settings  public.event_collection_settings;
  v_old       public.member_contributions;
  v_new       public.member_contributions;
  v_actor     uuid;
  v_amount    numeric;
  v_collected numeric;
begin
  select em.event_id into v_event_id from public.event_members em where em.id = p_member_id;
  if not found then
    raise exception 'Only the organizer can change expected contributions' using errcode = '42501';
  end if;
  v_event := private.collection_event(v_event_id, array['organizer'], 'change expected contributions');
  v_settings := private.active_collection(v_event_id, true);
  v_actor := private.current_member_id(v_event_id);

  perform private.lock_fund(v_event_id);
  select * into v_old from public.member_contributions c where c.event_id = v_event_id and c.member_id = p_member_id for update;
  if not found then
    raise exception '% isn''t part of the collection', private.member_name(p_member_id) using errcode = 'P0001';
  end if;

  v_amount := case when p_expected_amount is null then v_settings.default_amount
                   else private.money_value(p_expected_amount::text, 'The expected amount', true) end;
  select f.collected into v_collected from private.member_fund_positions(v_event_id) f where f.member_id = p_member_id;
  if v_amount < coalesce(v_collected, 0) then
    raise exception '% has already paid %. The expected amount can''t be lower',
      private.member_name(p_member_id), private.money_label(v_collected, v_event.currency) using errcode = 'P0001';
  end if;

  update public.member_contributions c
  set expected_amount = v_amount, is_custom = p_expected_amount is not null, updated_by = v_actor
  where c.id = v_old.id
  returning * into v_new;

  if v_old.expected_amount <> v_new.expected_amount or v_old.is_custom <> v_new.is_custom then
    perform private.log_event_change(
      v_event_id, v_actor, 'collection.contribution_changed', 'member', p_member_id,
      jsonb_build_object('expected_amount', v_old.expected_amount, 'is_custom', v_old.is_custom),
      jsonb_build_object('expected_amount', v_new.expected_amount, 'is_custom', v_new.is_custom),
      'collection_contribution_changed',
      private.member_name(v_actor) || ' set ' || private.member_name(p_member_id) || '''s contribution to '
        || private.money_label(v_amount, v_event.currency));
  end if;
  return v_new;
end;
$$;

create or replace function public.set_collection_status(p_event_id uuid, p_status text)
returns public.event_collection_settings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_old   public.event_collection_settings;
  v_new   public.event_collection_settings;
begin
  perform private.collection_event(p_event_id, array['organizer'], 'close or reopen the collection');
  v_old := private.active_collection(p_event_id, false);
  v_actor := private.current_member_id(p_event_id);
  if p_status is null or p_status not in ('active', 'closed') then
    raise exception 'Choose open or closed' using errcode = 'P0001';
  end if;
  if v_old.status = p_status then
    return v_old;
  end if;
  update public.event_collection_settings s
  set status = p_status,
      closed_by = case when p_status = 'closed' then v_actor end,
      closed_at = case when p_status = 'closed' then now() end
  where s.id = v_old.id
  returning * into v_new;
  perform private.log_event_change(
    p_event_id, v_actor, case when p_status = 'closed' then 'collection.closed' else 'collection.reopened' end,
    'event', p_event_id, jsonb_build_object('status', v_old.status), jsonb_build_object('status', p_status),
    'collection_status_changed',
    private.member_name(v_actor) || case when p_status = 'closed' then ' closed' else ' reopened' end || ' the initial collection');
  return v_new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Payments received
-- ---------------------------------------------------------------------------

-- Records one payment. The caller has passed the role checks and holds the fund lock.
-- Returns { "id": payment id, "duplicate": true when this idempotency key was already used }.
create or replace function private.insert_collection_payment(
  p_event public.events, p_fund public.event_funds, p_actor uuid, p_member_id uuid, p_amount numeric,
  p_key uuid, p_method text, p_date date, p_reference text, p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing   public.collection_payments;
  v_payment    public.collection_payments;
  v_member     public.event_members;
  v_expected   numeric;
  v_collected  numeric;
  v_amount     numeric;
  v_reference  text := nullif(btrim(coalesce(p_reference, '')), '');
  v_notes      text := nullif(btrim(coalesce(p_notes, '')), '');
  v_date       date;
begin
  if p_key is null then
    raise exception 'Missing request id' using errcode = 'P0001';
  end if;
  select * into v_existing from public.collection_payments cp where cp.event_id = p_event.id and cp.idempotency_key = p_key;
  if found then
    if v_existing.member_id is distinct from p_member_id or v_existing.amount <> coalesce(p_amount, -1) then
      raise exception 'That request id is already in use' using errcode = 'P0001';
    end if;
    return jsonb_build_object('id', v_existing.id, 'duplicate', true);
  end if;

  select * into v_member from public.event_members em where em.id = p_member_id and em.event_id = p_event.id;
  if not found then
    raise exception 'Choose someone in this event' using errcode = 'P0001';
  end if;
  if v_member.status not in ('invited', 'active') then
    raise exception '% is no longer part of this event', v_member.display_name using errcode = 'P0001';
  end if;
  select c.expected_amount into v_expected
  from public.member_contributions c where c.event_id = p_event.id and c.member_id = p_member_id;
  if not found then
    raise exception '% isn''t part of the collection', v_member.display_name using errcode = 'P0001';
  end if;

  v_amount := private.money_value(p_amount::text, 'The amount');
  if p_method is null or p_method not in ('cash', 'upi', 'bank_transfer', 'other') then
    raise exception 'Choose how it was paid' using errcode = 'P0001';
  end if;
  if char_length(v_reference) > 100 then
    raise exception 'Keep the reference under 100 characters' using errcode = 'P0001';
  end if;
  if char_length(v_notes) > 1000 then
    raise exception 'Keep the notes under 1,000 characters' using errcode = 'P0001';
  end if;
  v_date := private.payment_day(p_date);

  select f.collected into v_collected from private.member_fund_positions(p_event.id) f where f.member_id = p_member_id;
  if v_collected >= v_expected then
    raise exception '% has already paid in full', v_member.display_name using errcode = 'P0001';
  end if;
  if v_amount > v_expected - v_collected then
    raise exception '% has only % left to pay. Raise their expected amount first to take more',
      v_member.display_name, private.money_label(v_expected - v_collected, p_event.currency) using errcode = 'P0001';
  end if;

  insert into public.collection_payments (
    event_id, member_id, amount, payment_method, reference_number, payment_date, notes, recorded_by, idempotency_key
  ) values (
    p_event.id, p_member_id, v_amount, p_method, v_reference, v_date, v_notes, p_actor, p_key
  ) returning * into v_payment;

  insert into public.fund_transactions (
    event_id, event_fund_id, transaction_type, direction, amount, member_id, collection_payment_id,
    payment_method, reference_number, description, transaction_date, recorded_by
  ) values (
    p_event.id, p_fund.id, 'collection', 'in', v_amount, p_member_id, v_payment.id,
    p_method, v_reference, left('Contribution from ' || v_member.display_name, 500), v_date, p_actor
  );

  perform private.log_event_change(
    p_event.id, p_actor, 'collection.payment_recorded', 'collection_payment', v_payment.id,
    null, jsonb_strip_nulls(jsonb_build_object('member_id', p_member_id, 'amount', v_amount, 'payment_method', p_method,
                            'payment_date', v_date, 'reference_number', v_reference)),
    'collection_payment_recorded',
    private.member_name(p_actor) || ' recorded ' || private.money_label(v_amount, p_event.currency)
      || ' from ' || v_member.display_name || ' (' || private.method_label(p_method) || ')'
  );
  return jsonb_build_object('id', v_payment.id, 'duplicate', false);
end;
$$;

-- One payment from one member. Organizer or admin.
create or replace function public.record_collection_payment(
  p_event_id         uuid,
  p_member_id        uuid,
  p_amount           numeric,
  p_idempotency_key  uuid,
  p_payment_method   text default 'cash',
  p_payment_date     date default null,
  p_reference_number text default null,
  p_notes            text default null
)
returns public.collection_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event   public.events;
  v_fund    public.event_funds;
  v_result  jsonb;
  v_payment public.collection_payments;
begin
  v_event := private.collection_event(p_event_id, array['organizer', 'admin'], 'record collection payments');
  perform private.active_collection(p_event_id, true);
  v_fund := private.lock_fund(p_event_id);
  v_result := private.insert_collection_payment(
    v_event, v_fund, private.current_member_id(p_event_id), p_member_id, p_amount, p_idempotency_key,
    p_payment_method, p_payment_date, p_reference_number, p_notes);
  select * into v_payment from public.collection_payments cp where cp.id = (v_result ->> 'id')::uuid;
  return v_payment;
end;
$$;

-- Quick collection entry: several payments with one method and date. Each item is recorded on its own
-- (a savepoint each), so one bad line doesn't lose the others, and the result says what happened to
-- every line. Items: [{ "member_id", "amount", "idempotency_key", "reference_number"?, "notes"? }].
-- A retry with the same keys reports "duplicate" for lines already recorded.
create or replace function public.record_bulk_collection(
  p_event_id       uuid,
  p_items          jsonb,
  p_payment_method text default 'cash',
  p_payment_date   date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event   public.events;
  v_fund    public.event_funds;
  v_actor   uuid;
  v_item    jsonb;
  v_member  uuid;
  v_key     uuid;
  v_out     jsonb;
  v_results jsonb := '[]'::jsonb;
  v_count   integer := 0;
  v_total   numeric := 0;
begin
  v_event := private.collection_event(p_event_id, array['organizer', 'admin'], 'record collection payments');
  perform private.active_collection(p_event_id, true);
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Enter at least one amount' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_items) > 200 then
    raise exception 'Too many payments at once' using errcode = 'P0001';
  end if;
  v_fund := private.lock_fund(p_event_id);
  v_actor := private.current_member_id(p_event_id);

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_member := null;
    begin
      v_member := (v_item ->> 'member_id')::uuid;
      v_key := (v_item ->> 'idempotency_key')::uuid;
      v_out := private.insert_collection_payment(
        v_event, v_fund, v_actor, v_member, private.money_value(v_item ->> 'amount', 'The amount'), v_key,
        p_payment_method, p_payment_date, v_item ->> 'reference_number', v_item ->> 'notes');
      v_results := v_results || jsonb_build_object(
        'member_id', v_member, 'status', case when (v_out ->> 'duplicate')::boolean then 'duplicate' else 'recorded' end,
        'payment_id', v_out ->> 'id');
      if not (v_out ->> 'duplicate')::boolean then
        v_count := v_count + 1;
        v_total := v_total + (v_item ->> 'amount')::numeric;
      end if;
    exception when others then
      v_results := v_results || jsonb_build_object(
        'member_id', coalesce(v_member::text, v_item ->> 'member_id'), 'status', 'failed', 'message', sqlerrm);
    end;
  end loop;

  return jsonb_build_object('results', v_results, 'recorded_count', v_count, 'recorded_total', v_total);
end;
$$;

-- Marks a payment entered by mistake as reversed (the row stays) and takes it out of the fund. Organizer only.
create or replace function public.reverse_collection_payment(p_payment_id uuid, p_reason text)
returns public.collection_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old     public.collection_payments;
  v_new     public.collection_payments;
  v_event   public.events;
  v_fund    public.event_funds;
  v_actor   uuid;
  v_reason  text := nullif(btrim(coalesce(p_reason, '')), '');
  v_balance numeric;
begin
  select cp.* into v_old from public.collection_payments cp where cp.id = p_payment_id;
  if not found then
    raise exception 'Only the organizer can reverse payments' using errcode = '42501';
  end if;
  v_event := private.collection_event(v_old.event_id, array['organizer'], 'reverse payments');
  v_fund := private.lock_fund(v_old.event_id);
  select * into v_old from public.collection_payments cp where cp.id = p_payment_id for update;
  v_actor := private.current_member_id(v_old.event_id);

  if v_old.status = 'reversed' then
    raise exception 'This payment is already reversed' using errcode = 'P0001';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'Say why the payment is being reversed' using errcode = 'P0001';
  end if;
  if char_length(v_reason) > 500 then
    raise exception 'Keep the reason under 500 characters' using errcode = 'P0001';
  end if;
  v_balance := private.fund_balance(v_old.event_id);
  if v_balance < v_old.amount then
    raise exception 'The event fund has only %, less than this payment. Its money has already been spent',
      private.money_label(v_balance, v_event.currency) using errcode = 'P0001';
  end if;

  update public.collection_payments cp
  set status = 'reversed', reversed_by = v_actor, reversed_at = now(), reversal_reason = v_reason
  where cp.id = v_old.id
  returning * into v_new;

  insert into public.fund_transactions (
    event_id, event_fund_id, transaction_type, direction, amount, member_id, collection_payment_id,
    description, notes, transaction_date, recorded_by
  ) values (
    v_old.event_id, v_fund.id, 'reversal', 'out', v_old.amount, v_old.member_id, v_old.id,
    left('Reversed: contribution from ' || private.member_name(v_old.member_id), 500), v_reason, current_date, v_actor
  );

  perform private.log_event_change(
    v_old.event_id, v_actor, 'collection.payment_reversed', 'collection_payment', v_old.id,
    jsonb_build_object('status', v_old.status),
    jsonb_build_object('status', 'reversed', 'reason', v_reason, 'amount', v_old.amount),
    'collection_payment_reversed',
    private.member_name(v_actor) || ' reversed ' || private.money_label(v_old.amount, v_event.currency)
      || ' from ' || private.member_name(v_old.member_id) || ': “' || v_reason || '”'
  );
  return v_new;
end;
$$;

-- Pays money back to a member out of the fund (or records it as carried forward). Organizer only.
-- At most what the fund holds and what the member is owed.
create or replace function public.record_collection_refund(
  p_event_id         uuid,
  p_member_id        uuid,
  p_amount           numeric,
  p_idempotency_key  uuid,
  p_payment_method   text default 'cash',
  p_refund_date      date default null,
  p_reference_number text default null,
  p_notes            text default null
)
returns public.fund_transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event     public.events;
  v_fund      public.event_funds;
  v_actor     uuid;
  v_existing  public.fund_transactions;
  v_row       public.fund_transactions;
  v_amount    numeric;
  v_balance   numeric;
  v_net       numeric;
  v_name      text;
  v_reference text := nullif(btrim(coalesce(p_reference_number, '')), '');
  v_notes     text := nullif(btrim(coalesce(p_notes, '')), '');
  v_date      date;
begin
  v_event := private.collection_event(p_event_id, array['organizer'], 'record refunds');
  if p_idempotency_key is null then
    raise exception 'Missing request id' using errcode = 'P0001';
  end if;
  v_fund := private.lock_fund(p_event_id);
  v_actor := private.current_member_id(p_event_id);

  select * into v_existing from public.fund_transactions t where t.event_id = p_event_id and t.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.transaction_type <> 'refund' or v_existing.member_id is distinct from p_member_id then
      raise exception 'That request id is already in use' using errcode = 'P0001';
    end if;
    return v_existing;
  end if;

  select em.display_name into v_name from public.event_members em where em.id = p_member_id and em.event_id = p_event_id;
  if not found then
    raise exception 'Choose someone in this event' using errcode = 'P0001';
  end if;
  v_amount := private.money_value(p_amount::text, 'The refund');
  if p_payment_method is null or p_payment_method not in ('cash', 'upi', 'bank_transfer', 'other', 'carried_forward') then
    raise exception 'Choose how the money was returned' using errcode = 'P0001';
  end if;
  if char_length(v_reference) > 100 or char_length(v_notes) > 1000 then
    raise exception 'The reference or notes are too long' using errcode = 'P0001';
  end if;
  v_date := private.payment_day(p_refund_date);

  v_balance := private.fund_balance(p_event_id);
  if v_amount > v_balance then
    raise exception 'The event fund has only %', private.money_label(v_balance, v_event.currency) using errcode = 'P0001';
  end if;
  select b.net into v_net from private.event_balances(p_event_id) b where b.member_id = p_member_id;
  if coalesce(v_net, 0) <= 0 then
    raise exception '% isn''t owed anything right now', v_name using errcode = 'P0001';
  end if;
  if v_amount > v_net then
    raise exception '% is owed % at most', v_name, private.money_label(v_net, v_event.currency) using errcode = 'P0001';
  end if;

  insert into public.fund_transactions (
    event_id, event_fund_id, transaction_type, direction, amount, member_id, payment_method, reference_number,
    description, notes, transaction_date, recorded_by, idempotency_key
  ) values (
    p_event_id, v_fund.id, 'refund', 'out', v_amount, p_member_id, p_payment_method, v_reference,
    left(case when p_payment_method = 'carried_forward' then 'Carried forward for ' else 'Refund to ' end || v_name, 500),
    v_notes, v_date, v_actor, p_idempotency_key
  ) returning * into v_row;

  perform private.log_event_change(
    p_event_id, v_actor, 'collection.refund_recorded', 'fund_transaction', v_row.id, null,
    jsonb_strip_nulls(jsonb_build_object('member_id', p_member_id, 'amount', v_amount, 'payment_method', p_payment_method,
                      'reference_number', v_reference)),
    'collection_refund_recorded',
    private.member_name(v_actor)
      || case when p_payment_method = 'carried_forward' then ' carried forward ' else ' refunded ' end
      || private.money_label(v_amount, v_event.currency)
      || case when p_payment_method = 'carried_forward' then ' for ' else ' to ' end || v_name
  );
  return v_row;
end;
$$;

-- A documented correction for one member: money they put into the fund outside the collection (in),
-- or took out of it other than as a refund (out). A reason is required. Organizer only.
create or replace function public.record_fund_adjustment(
  p_event_id        uuid,
  p_member_id       uuid,
  p_direction       text,
  p_amount          numeric,
  p_reason          text,
  p_idempotency_key uuid,
  p_date            date default null
)
returns public.fund_transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event    public.events;
  v_fund     public.event_funds;
  v_actor    uuid;
  v_existing public.fund_transactions;
  v_row      public.fund_transactions;
  v_amount   numeric;
  v_balance  numeric;
  v_name     text;
  v_reason   text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  v_event := private.collection_event(p_event_id, array['organizer'], 'record fund adjustments');
  if p_idempotency_key is null then
    raise exception 'Missing request id' using errcode = 'P0001';
  end if;
  v_fund := private.lock_fund(p_event_id);
  v_actor := private.current_member_id(p_event_id);

  select * into v_existing from public.fund_transactions t where t.event_id = p_event_id and t.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.transaction_type <> 'adjustment' or v_existing.member_id is distinct from p_member_id then
      raise exception 'That request id is already in use' using errcode = 'P0001';
    end if;
    return v_existing;
  end if;

  select em.display_name into v_name from public.event_members em where em.id = p_member_id and em.event_id = p_event_id;
  if not found then
    raise exception 'Choose who the adjustment is for' using errcode = 'P0001';
  end if;
  if p_direction is null or p_direction not in ('in', 'out') then
    raise exception 'Choose money in or money out' using errcode = 'P0001';
  end if;
  v_amount := private.money_value(p_amount::text, 'The amount');
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'Say why the adjustment is needed' using errcode = 'P0001';
  end if;
  if char_length(v_reason) > 1000 then
    raise exception 'Keep the reason under 1,000 characters' using errcode = 'P0001';
  end if;
  if p_direction = 'out' then
    v_balance := private.fund_balance(p_event_id);
    if v_amount > v_balance then
      raise exception 'The event fund has only %', private.money_label(v_balance, v_event.currency) using errcode = 'P0001';
    end if;
  end if;

  insert into public.fund_transactions (
    event_id, event_fund_id, transaction_type, direction, amount, member_id, description, notes,
    transaction_date, recorded_by, idempotency_key
  ) values (
    p_event_id, v_fund.id, 'adjustment', p_direction, v_amount, p_member_id,
    left(case when p_direction = 'in' then 'Adjustment: money in from ' else 'Adjustment: money out to ' end || v_name, 500),
    v_reason, private.payment_day(p_date), v_actor, p_idempotency_key
  ) returning * into v_row;

  perform private.log_event_change(
    p_event_id, v_actor, 'collection.adjustment_recorded', 'fund_transaction', v_row.id, null,
    jsonb_build_object('member_id', p_member_id, 'direction', p_direction, 'amount', v_amount, 'reason', v_reason),
    'collection_adjustment_recorded',
    private.member_name(v_actor) || ' recorded an adjustment of '
      || case when p_direction = 'in' then '+' else '−' end || private.money_label(v_amount, v_event.currency)
      || ' for ' || v_name || ': “' || v_reason || '”'
  );
  return v_row;
end;
$$;

-- Attaches an uploaded receipt to a payment. Organizer or admin.
create or replace function public.attach_collection_receipt(p_payment_id uuid, p_storage_path text)
returns public.collection_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old   public.collection_payments;
  v_new   public.collection_payments;
  v_actor uuid;
begin
  select * into v_old from public.collection_payments cp where cp.id = p_payment_id for update;
  if not found then
    raise exception 'Only the organizer or an admin can add receipts' using errcode = '42501';
  end if;
  perform private.collection_event(v_old.event_id, array['organizer', 'admin'], 'add receipts');
  v_actor := private.current_member_id(v_old.event_id);
  if v_old.receipt_path is not null then
    raise exception 'This payment already has a receipt' using errcode = 'P0001';
  end if;
  if coalesce(p_storage_path, '') !~ ('^' || v_old.event_id::text || '/' || v_old.id::text
                                     || '/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$') then
    raise exception 'The receipt is stored in the wrong place' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from storage.objects o where o.bucket_id = 'collection-receipts' and o.name = p_storage_path
  ) then
    raise exception 'The upload didn''t finish. Try again' using errcode = 'P0001';
  end if;

  update public.collection_payments cp set receipt_path = p_storage_path where cp.id = v_old.id returning * into v_new;
  perform private.log_event_change(
    v_old.event_id, v_actor, 'collection.receipt_added', 'collection_payment', v_old.id,
    null, jsonb_build_object('receipt_path', p_storage_path), 'collection_receipt_added',
    private.member_name(v_actor) || ' added a receipt to a payment from ' || private.member_name(v_old.member_id));
  return v_new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------------

-- Everything the collection screen needs, for any member. No references, notes or receipts:
-- those are in get_member_collection_history (the member themselves or managers).
create or replace function public.get_event_collection(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_settings public.event_collection_settings;
  v_fund     public.event_funds;
  v_members  jsonb;
  v_fund_out jsonb;
begin
  if (select auth.uid()) is null or not private.is_event_member(p_event_id) then
    raise exception 'Only members of this event can see its collection' using errcode = '42501';
  end if;
  select * into v_settings from public.event_collection_settings s where s.event_id = p_event_id;
  select * into v_fund from public.event_funds f where f.event_id = p_event_id;

  if v_fund.id is not null then
    select jsonb_build_object(
      'balance', coalesce(sum(case t.direction when 'in' then t.amount else -t.amount end), 0),
      'collected', coalesce(sum(t.amount) filter (where t.transaction_type = 'collection'), 0),
      'reversed', coalesce(sum(t.amount) filter (where t.transaction_type = 'reversal'), 0),
      'spent', coalesce(sum(case t.transaction_type when 'expense' then t.amount when 'expense_return' then -t.amount end), 0),
      'refunded', coalesce(sum(t.amount) filter (where t.transaction_type = 'refund' and t.payment_method <> 'carried_forward'), 0),
      'carried_forward', coalesce(sum(t.amount) filter (where t.transaction_type = 'refund' and t.payment_method = 'carried_forward'), 0),
      'adjusted_in', coalesce(sum(t.amount) filter (where t.transaction_type = 'adjustment' and t.direction = 'in'), 0),
      'adjusted_out', coalesce(sum(t.amount) filter (where t.transaction_type = 'adjustment' and t.direction = 'out'), 0),
      'transaction_count', count(t.id),
      'pending_spending', coalesce((
        select sum(p.amount) from public.expense_payments p join public.expenses e on e.id = p.expense_id
        where e.event_id = p_event_id and e.status = 'pending' and p.source = 'fund'), 0)
    ) into v_fund_out
    from public.fund_transactions t
    where t.event_id = p_event_id;
  end if;

  if v_settings.id is not null then
    select coalesce(jsonb_agg(x.r order by x.r ->> 'display_name'), '[]'::jsonb) into v_members
    from (
      select jsonb_build_object(
        'member_id', em.id, 'display_name', em.display_name, 'role', em.role, 'status', em.status,
        'has_account', em.user_id is not null and em.status = 'active',
        'expected', case when em.status in ('invited', 'active') then c.expected_amount
                         else least(c.expected_amount, coalesce(f.collected, 0)) end,
        'is_custom', c.is_custom,
        'received', coalesce(f.collected, 0),
        'refunded', coalesce(f.refunded, 0),
        'adjusted_in', coalesce(f.adjusted_in, 0),
        'adjusted_out', coalesce(f.adjusted_out, 0),
        'payment_count', (select count(*) from public.collection_payments cp
                          where cp.event_id = p_event_id and cp.member_id = em.id and cp.status = 'received'),
        'last_payment_date', (select max(cp.payment_date) from public.collection_payments cp
                              where cp.event_id = p_event_id and cp.member_id = em.id and cp.status = 'received')
      ) as r
      from public.member_contributions c
      join public.event_members em on em.id = c.member_id
      left join private.member_fund_positions(p_event_id) f on f.member_id = em.id
      where c.event_id = p_event_id
        and (em.status in ('invited', 'active') or coalesce(f.collected, 0) > 0 or coalesce(f.refunded, 0) > 0
             or coalesce(f.adjusted_in, 0) > 0 or coalesce(f.adjusted_out, 0) > 0)
    ) x;
  end if;

  return jsonb_build_object(
    'settings', case when v_settings.id is null then null else jsonb_build_object(
      'enabled', v_settings.enabled, 'collection_type', v_settings.collection_type,
      'default_amount', v_settings.default_amount, 'deadline', v_settings.deadline, 'status', v_settings.status,
      'closed_at', v_settings.closed_at) end,
    'fund', v_fund_out,
    'members', coalesce(v_members, '[]'::jsonb)
  );
end;
$$;

-- One member's payments, refunds and adjustments, with references. The member themselves, or managers.
create or replace function public.get_member_collection_history(p_member_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
begin
  select em.event_id into v_event_id from public.event_members em where em.id = p_member_id;
  if (select auth.uid()) is null or v_event_id is null
     or not (private.can_manage_event(v_event_id) or private.current_member_id(v_event_id) = p_member_id) then
    raise exception 'You can see only your own payment history' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', cp.id, 'amount', cp.amount, 'payment_method', cp.payment_method, 'reference_number', cp.reference_number,
        'payment_date', cp.payment_date, 'notes', cp.notes, 'status', cp.status, 'receipt_path', cp.receipt_path,
        'recorded_by_name', private.member_name(cp.recorded_by), 'created_at', cp.created_at,
        'reversed_by_name', case when cp.reversed_by is not null then private.member_name(cp.reversed_by) end,
        'reversed_at', cp.reversed_at, 'reversal_reason', cp.reversal_reason
      ) order by cp.payment_date, cp.created_at)
      from public.collection_payments cp where cp.member_id = p_member_id), '[]'::jsonb),
    'returns', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'transaction_type', t.transaction_type, 'direction', t.direction, 'amount', t.amount,
        'payment_method', t.payment_method, 'reference_number', t.reference_number, 'description', t.description,
        'notes', t.notes, 'transaction_date', t.transaction_date, 'created_at', t.created_at,
        'recorded_by_name', private.member_name(t.recorded_by)
      ) order by t.transaction_date, t.created_at)
      from public.fund_transactions t
      where t.member_id = p_member_id and t.transaction_type in ('refund', 'adjustment')), '[]'::jsonb)
  );
end;
$$;

-- The fund ledger with a running balance, in the order things were recorded. Any member; references
-- and notes only for managers and for the member a row is about.
create or replace function public.get_fund_ledger(p_event_id uuid)
returns table (
  id uuid, transaction_type text, direction text, amount numeric, balance numeric, description text,
  member_id uuid, member_name text, expense_id uuid, collection_payment_id uuid, payment_method text,
  reference_number text, notes text, transaction_date date, created_at timestamptz, recorded_by_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_manager boolean;
  v_me      uuid;
begin
  if (select auth.uid()) is null or not private.is_event_member(p_event_id) then
    raise exception 'Only members of this event can see its fund' using errcode = '42501';
  end if;
  v_manager := private.can_manage_event(p_event_id);
  v_me := private.current_member_id(p_event_id);
  return query
  select t.id, t.transaction_type, t.direction, t.amount,
         sum(case t.direction when 'in' then t.amount else -t.amount end)
           over (order by t.created_at, t.id rows between unbounded preceding and current row),
         t.description, t.member_id,
         case when t.member_id is not null then private.member_name(t.member_id) end,
         t.expense_id, t.collection_payment_id, t.payment_method,
         case when v_manager or t.member_id = v_me then t.reference_number end,
         case when v_manager or t.member_id = v_me or t.transaction_type in ('adjustment', 'reversal') then t.notes end,
         t.transaction_date, t.created_at,
         case when t.recorded_by is not null then private.member_name(t.recorded_by) end
  from public.fund_transactions t
  where t.event_id = p_event_id
  order by t.created_at, t.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke execute on function
  public.ensure_member_in_expense_event(),
  private.fund_balance(uuid),
  private.member_fund_positions(uuid),
  private.method_label(text),
  private.collection_event(uuid, text[], text),
  private.active_collection(uuid, boolean),
  private.lock_fund(uuid),
  private.payment_day(date),
  private.ensure_contributions(uuid),
  private.apply_collection_settings(public.events, uuid, boolean, text, numeric, date),
  private.member_contribution_trigger(),
  private.sync_fund_expense(uuid),
  private.fund_expense_trigger(),
  private.events_guard_fund(),
  private.expense_snapshot(uuid),
  private.write_expense_lines(uuid, numeric, jsonb, text, jsonb, uuid[]),
  private.event_balances(uuid),
  private.insert_collection_payment(public.events, public.event_funds, uuid, uuid, numeric, uuid, text, date, text, text)
from public, anon, authenticated;

revoke execute on function
  public.get_event_balances(uuid),
  public.setup_event_collection(uuid, boolean, text, numeric, date),
  public.create_event_with_collection(text, date, jsonb, text, text, text, date, text, numeric, boolean, text, uuid),
  public.update_member_contribution(uuid, numeric),
  public.set_collection_status(uuid, text),
  public.record_collection_payment(uuid, uuid, numeric, uuid, text, date, text, text),
  public.record_bulk_collection(uuid, jsonb, text, date),
  public.reverse_collection_payment(uuid, text),
  public.record_collection_refund(uuid, uuid, numeric, uuid, text, date, text, text),
  public.record_fund_adjustment(uuid, uuid, text, numeric, text, uuid, date),
  public.attach_collection_receipt(uuid, text),
  public.get_event_collection(uuid),
  public.get_member_collection_history(uuid),
  public.get_fund_ledger(uuid)
from public, anon;

grant execute on function
  public.get_event_balances(uuid),
  public.setup_event_collection(uuid, boolean, text, numeric, date),
  public.create_event_with_collection(text, date, jsonb, text, text, text, date, text, numeric, boolean, text, uuid),
  public.update_member_contribution(uuid, numeric),
  public.set_collection_status(uuid, text),
  public.record_collection_payment(uuid, uuid, numeric, uuid, text, date, text, text),
  public.record_bulk_collection(uuid, jsonb, text, date),
  public.reverse_collection_payment(uuid, text),
  public.record_collection_refund(uuid, uuid, numeric, uuid, text, date, text, text),
  public.record_fund_adjustment(uuid, uuid, text, numeric, text, uuid, date),
  public.attach_collection_receipt(uuid, text),
  public.get_event_collection(uuid),
  public.get_member_collection_history(uuid),
  public.get_fund_ledger(uuid)
to authenticated, service_role;
