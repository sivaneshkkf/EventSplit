-- EventSplit Phase 5: expense management (spec §6, §7).
--
-- Every write goes through a security-definer RPC that checks the caller's
-- role, validates the money, and writes the audit log, the activity feed,
-- an expense revision and any notifications in the same transaction:
--
--   create_expense / update_expense   expense + payers + shares
--   approve_expense / reject_expense  organizer or admin, never their own
--   void_expense                      organizer only; voided rows stay for history
--   add_expense_attachment / remove_expense_attachment   receipt records
--   create_expense_category           a custom category for the caller
--
-- Money rules (money-engine skill):
--   * Amounts arrive as decimals with at most 2 places; more is refused, never
--     rounded. Inside the split calculation they are integer paise.
--   * The server computes equal, percentage and weighted shares itself with the
--     same largest-remainder rule as the client engine (leftover paise to the
--     largest remainders, ties to the smaller member id), so the client only
--     ever previews. Custom shares are taken as given and must add up.
--   * sum(payments) = amount = sum(shares), checked here with a clear message
--     and again by the deferred assert_expense_balanced trigger.
--   * Payers and sharers are independent lists; unselected members get nothing.
--
-- Roles (roles-and-routes reference):
--   * Organizer and admins: expenses are approved at once; they edit any
--     expense that isn't voided.
--   * Participants: with approval on, their expenses wait as pending; they edit
--     their own expense only while it is pending or rejected, which resubmits it.
--   * Nobody approves or rejects their own expense. Only the organizer voids.
--   * Cancelled and archived events are read-only.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- A decimal amount from JSON or an argument: positive (or zero when allowed),
-- at most 2 decimal places, at most 10,000,000,000.00.
create or replace function private.money_value(p_value text, p_label text, p_allow_zero boolean default false)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  v numeric;
begin
  if p_value is null or btrim(p_value) !~ '^[0-9]+(\.[0-9]+)?$' then
    raise exception '% must be a number', p_label using errcode = 'P0001';
  end if;
  v := btrim(p_value)::numeric;
  if v <> round(v, 2) then
    raise exception '% can have at most 2 decimal places', p_label using errcode = 'P0001';
  end if;
  if v > 10000000000 then
    raise exception '% is too large', p_label using errcode = 'P0001';
  end if;
  if v < 0 or (v = 0 and not p_allow_zero) then
    raise exception '% must be greater than zero', p_label using errcode = 'P0001';
  end if;
  return v;
end;
$$;

-- "INR 6,000.00" (or "6,000.00" without a currency), for messages and the activity feed.
create or replace function private.money_label(p_amount numeric, p_currency text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_currency || ' ', '') || btrim(to_char(p_amount, 'FM999,999,999,990.00'))
$$;

-- The largest-remainder split, identical to allocate() in src/utils/money.js.
-- p_parts: [{ "member_id": uuid, "units": positive integer }]. Returns each
-- member's share in rupees (numeric(14,2)).
create or replace function private.allocate_shares(p_total numeric, p_parts jsonb)
returns table (member_id uuid, share numeric)
language sql
immutable
set search_path = ''
as $$
  with parts as (
    select (e ->> 'member_id')::uuid as member_id, (e ->> 'units')::numeric as units
    from jsonb_array_elements(p_parts) e
  ),
  totals as (
    select round(p_total * 100) as paise, sum(units) as unit_sum from parts
  ),
  base as (
    select p.member_id,
           div(t.paise * p.units, t.unit_sum) as share_paise,
           mod(t.paise * p.units, t.unit_sum) as remainder,
           t.paise
    from parts p cross join totals t
  ),
  ranked as (
    select b.*,
           row_number() over (order by b.remainder desc, b.member_id asc) as rn,
           b.paise - sum(b.share_paise) over () as leftover
    from base b
  )
  select r.member_id, ((r.share_paise + case when r.rn <= r.leftover then 1 else 0 end) / 100.0)::numeric(14, 2)
  from ranked r
$$;

-- The expense as stored, with its payers and shares, for revisions and the audit log.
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
      select jsonb_agg(jsonb_build_object('member_id', p.member_id, 'amount', p.amount) order by p.member_id)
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

-- Event must exist and accept changes; returns it.
create or replace function private.writable_event(p_event_id uuid)
returns public.events
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  select * into v_event from public.events e where e.id = p_event_id;
  if not found then
    raise exception 'Event not found' using errcode = '42501';
  end if;
  if v_event.status in ('cancelled', 'archived') then
    raise exception 'This event is %. Reopen it to change expenses', v_event.status using errcode = 'P0001';
  end if;
  return v_event;
end;
$$;

-- Validates and (re)writes an expense's payers and shares.
--   p_payments: [{ "member_id", "amount" }]
--   p_splits:   [{ "member_id", "share_amount" (custom), "percentage" (percentage), "weight" (weighted) }]
--   p_allowed:  member ids that may appear (members in the event, plus members
--               already on this expense when editing).
create or replace function private.write_expense_lines(
  p_expense_id uuid, p_amount numeric, p_payments jsonb, p_split_type text, p_splits jsonb, p_allowed uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row     jsonb;
  v_member  uuid;
  v_seen    uuid[] := '{}';
  v_value   numeric;
  v_total   numeric := 0;
  v_parts   jsonb := '[]'::jsonb;
  v_custom  jsonb := '[]'::jsonb;
begin
  -- Payers ------------------------------------------------------------------
  if p_payments is null or jsonb_typeof(p_payments) <> 'array' or jsonb_array_length(p_payments) = 0 then
    raise exception 'Add at least one payer' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_payments) > 100 then
    raise exception 'Too many payers' using errcode = 'P0001';
  end if;
  for v_row in select * from jsonb_array_elements(p_payments) loop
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

  insert into public.expense_payments (expense_id, member_id, amount)
  select p_expense_id, (e ->> 'member_id')::uuid, btrim(e ->> 'amount')::numeric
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

-- Notifies everyone in the event with one of p_roles who has an account,
-- except p_except (a member id).
create or replace function private.notify_members(
  p_event_id uuid, p_roles text[], p_except uuid, p_title text, p_message text, p_type text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, event_id, title, message, type)
  select distinct em.user_id, p_event_id, left(p_title, 200), left(p_message, 2000), p_type
  from public.event_members em
  where em.event_id = p_event_id
    and em.status = 'active'
    and em.user_id is not null
    and em.role = any (p_roles)
    and em.id is distinct from p_except;
$$;

-- Notifies one member, if they have an account and aren't p_except.
create or replace function private.notify_member(
  p_member_id uuid, p_except uuid, p_title text, p_message text, p_type text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, event_id, title, message, type)
  select em.user_id, em.event_id, left(p_title, 200), left(p_message, 2000), p_type
  from public.event_members em
  where em.id = p_member_id
    and em.id is distinct from p_except
    and em.status = 'active'
    and em.user_id is not null;
$$;

-- A category the caller may put on an expense: a default one or their own.
create or replace function private.usable_category(p_category_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.expense_categories c
    where c.id = p_category_id
      and (c.is_default or c.created_by = (select auth.uid()))
  )
$$;

-- ---------------------------------------------------------------------------
-- create_expense
-- ---------------------------------------------------------------------------

create or replace function public.create_expense(
  p_event_id     uuid,
  p_title        text,
  p_amount       numeric,
  p_category_id  uuid,
  p_expense_date date,
  p_payments     jsonb,
  p_split_type   text,
  p_splits       jsonb,
  p_description  text default null,
  p_notes        text default null,
  -- Client-generated id (the offline idempotency key). A retried submit with
  -- the same id returns the expense it already created.
  p_expense_id   uuid default null
)
returns public.expenses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor    uuid := private.current_member_id(p_event_id);
  v_role     text;
  v_event    public.events;
  v_expense  public.expenses;
  v_status   text;
  v_title    text := btrim(coalesce(p_title, ''));
  v_allowed  uuid[];
  v_label    text;
begin
  if (select auth.uid()) is null or v_actor is null then
    raise exception 'Only members of this event can add expenses' using errcode = '42501';
  end if;

  if p_expense_id is not null then
    select * into v_expense from public.expenses e where e.id = p_expense_id;
    if found then
      if v_expense.event_id <> p_event_id or v_expense.submitted_by <> v_actor then
        raise exception 'That expense id is already in use' using errcode = 'P0001';
      end if;
      return v_expense;
    end if;
  end if;

  v_event := private.writable_event(p_event_id);
  select em.role into v_role from public.event_members em where em.id = v_actor;

  if char_length(v_title) not between 1 and 120 then
    raise exception 'Give the expense a title (up to 120 characters)' using errcode = 'P0001';
  end if;
  perform private.money_value(p_amount::text, 'The amount');
  if p_category_id is null or not private.usable_category(p_category_id) then
    raise exception 'Choose a category' using errcode = 'P0001';
  end if;
  if p_expense_date is null then
    raise exception 'Choose the date of the expense' using errcode = 'P0001';
  end if;

  v_status := case
    when v_role in ('organizer', 'admin') or not v_event.require_expense_approval then 'approved'
    else 'pending'
  end;

  insert into public.expenses (
    id, event_id, title, description, notes, amount, category_id, expense_date,
    status, submitted_by, approved_by, approved_at
  ) values (
    coalesce(p_expense_id, gen_random_uuid()), p_event_id, v_title,
    nullif(btrim(p_description), ''), nullif(btrim(p_notes), ''), p_amount, p_category_id, p_expense_date,
    v_status, v_actor,
    case when v_status = 'approved' then v_actor end,
    case when v_status = 'approved' then now() end
  )
  returning * into v_expense;

  select array_agg(em.id) into v_allowed
  from public.event_members em
  where em.event_id = p_event_id and em.status in ('invited', 'active');

  perform private.write_expense_lines(v_expense.id, p_amount, p_payments, p_split_type, p_splits, v_allowed);

  insert into public.expense_revisions (expense_id, revision_number, previous_values, new_values, changed_by)
  values (v_expense.id, 1, null, private.expense_snapshot(v_expense.id), v_actor);

  v_label := '“' || v_title || '” (' || private.money_label(p_amount, v_event.currency) || ')';
  perform private.log_event_change(
    p_event_id, v_actor, 'expense.created', 'expense', v_expense.id,
    null, private.expense_snapshot(v_expense.id),
    case when v_status = 'pending' then 'expense_submitted' else 'expense_added' end,
    private.member_name(v_actor)
      || case when v_status = 'pending' then ' submitted ' || v_label || ' for approval' else ' added ' || v_label end
  );

  if v_status = 'pending' then
    perform private.notify_members(
      p_event_id, array['organizer', 'admin'], v_actor,
      'Expense to review: ' || v_title,
      private.member_name(v_actor) || ' submitted ' || v_label || ' in ' || v_event.name || '.',
      'expense_submitted'
    );
  end if;

  return v_expense;
end;
$$;

-- ---------------------------------------------------------------------------
-- update_expense (optimistic locking on version)
-- ---------------------------------------------------------------------------

create or replace function public.update_expense(
  p_expense_id   uuid,
  p_version      integer,
  p_title        text,
  p_amount       numeric,
  p_category_id  uuid,
  p_expense_date date,
  p_payments     jsonb,
  p_split_type   text,
  p_splits       jsonb,
  p_description  text default null,
  p_notes        text default null
)
returns public.expenses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old      public.expenses;
  v_expense  public.expenses;
  v_event    public.events;
  v_actor    uuid;
  v_role     text;
  v_manager  boolean;
  v_status   text;
  v_title    text := btrim(coalesce(p_title, ''));
  v_allowed  uuid[];
  v_before   jsonb;
  v_label    text;
begin
  select * into v_old from public.expenses e where e.id = p_expense_id for update;
  v_actor := case when found then private.current_member_id(v_old.event_id) end;
  if (select auth.uid()) is null or v_actor is null then
    raise exception 'You can''t edit this expense' using errcode = '42501';
  end if;
  select em.role into v_role from public.event_members em where em.id = v_actor;
  v_manager := v_role in ('organizer', 'admin');

  if v_old.status = 'voided' then
    raise exception 'A voided expense can''t be edited' using errcode = 'P0001';
  end if;
  if not v_manager then
    if v_old.submitted_by <> v_actor then
      raise exception 'You can edit only the expenses you added' using errcode = '42501';
    end if;
    if v_old.status not in ('pending', 'rejected') then
      raise exception 'This expense is already approved. Ask the organizer or an admin to change it' using errcode = '42501';
    end if;
  end if;
  if p_version is distinct from v_old.version then
    raise exception 'Someone else changed this expense. Reload it to see their changes' using errcode = 'PT409';
  end if;

  v_event := private.writable_event(v_old.event_id);

  if char_length(v_title) not between 1 and 120 then
    raise exception 'Give the expense a title (up to 120 characters)' using errcode = 'P0001';
  end if;
  perform private.money_value(p_amount::text, 'The amount');
  if p_category_id is null
     or (p_category_id <> v_old.category_id and not private.usable_category(p_category_id)) then
    raise exception 'Choose a category' using errcode = 'P0001';
  end if;
  if p_expense_date is null then
    raise exception 'Choose the date of the expense' using errcode = 'P0001';
  end if;

  -- Approved and pending expenses edited by the organizer or an admin keep
  -- their status. Anything else is a resubmission and goes through approval
  -- again, unless approval is off or the submitter is themselves a manager.
  v_status := case
    when v_manager and v_old.status in ('approved', 'pending') then v_old.status
    when not v_event.require_expense_approval then 'approved'
    when v_manager and v_old.submitted_by = v_actor then 'approved'
    else 'pending'
  end;

  v_before := private.expense_snapshot(v_old.id);

  -- Members already on the expense may stay on it after they leave the event.
  select array_agg(distinct m) into v_allowed from (
    select em.id as m from public.event_members em
    where em.event_id = v_old.event_id and em.status in ('invited', 'active')
    union select p.member_id from public.expense_payments p where p.expense_id = v_old.id
    union select s.member_id from public.expense_splits s where s.expense_id = v_old.id
  ) x;

  update public.expenses e set
    title = v_title,
    description = nullif(btrim(p_description), ''),
    notes = nullif(btrim(p_notes), ''),
    amount = p_amount,
    category_id = p_category_id,
    expense_date = p_expense_date,
    status = v_status,
    approved_by = case
      when v_status = 'approved' and v_old.status = 'approved' then v_old.approved_by
      when v_status = 'approved' then v_actor
    end,
    approved_at = case
      when v_status = 'approved' and v_old.status = 'approved' then v_old.approved_at
      when v_status = 'approved' then now()
    end,
    version = v_old.version + 1
  where e.id = v_old.id
  returning * into v_expense;

  perform private.write_expense_lines(v_expense.id, p_amount, p_payments, p_split_type, p_splits, v_allowed);

  insert into public.expense_revisions (expense_id, revision_number, previous_values, new_values, changed_by)
  values (v_expense.id, v_expense.version, v_before, private.expense_snapshot(v_expense.id), v_actor);

  v_label := '“' || v_title || '” (' || private.money_label(p_amount, v_event.currency) || ')';
  perform private.log_event_change(
    v_expense.event_id, v_actor, 'expense.updated', 'expense', v_expense.id,
    v_before, private.expense_snapshot(v_expense.id), 'expense_updated',
    private.member_name(v_actor) || ' edited ' || v_label
      || case when v_status = 'pending' and v_old.status <> 'pending' then ' and resubmitted it for approval' else '' end
  );

  perform private.notify_member(
    v_expense.submitted_by, v_actor,
    'Expense edited: ' || v_title,
    private.member_name(v_actor) || ' edited ' || v_label || ' in ' || v_event.name || '.',
    'expense_updated'
  );
  if v_status = 'pending' and v_old.status <> 'pending' then
    perform private.notify_members(
      v_expense.event_id, array['organizer', 'admin'], v_actor,
      'Expense to review: ' || v_title,
      private.member_name(v_actor) || ' resubmitted ' || v_label || ' in ' || v_event.name || '.',
      'expense_submitted'
    );
  end if;

  return v_expense;
end;
$$;

-- ---------------------------------------------------------------------------
-- approve_expense / reject_expense
-- ---------------------------------------------------------------------------

create or replace function private.review_expense(
  p_expense_id uuid, p_version integer, p_decision text, p_comments text
)
returns public.expenses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old      public.expenses;
  v_expense  public.expenses;
  v_event    public.events;
  v_actor    uuid;
  v_comments text := nullif(btrim(coalesce(p_comments, '')), '');
  v_label    text;
begin
  select * into v_old from public.expenses e where e.id = p_expense_id for update;
  v_actor := case when found then private.current_member_id(v_old.event_id) end;
  if (select auth.uid()) is null or v_actor is null
     or not private.has_event_role(v_old.event_id, array['organizer', 'admin']) then
    raise exception 'Only the organizer or an admin can review expenses' using errcode = '42501';
  end if;
  if v_old.submitted_by = v_actor then
    raise exception 'You can''t review your own expense. Ask the organizer or another admin' using errcode = '42501';
  end if;
  if v_old.status <> 'pending' then
    raise exception 'This expense is already %', v_old.status using errcode = 'P0001';
  end if;
  if p_version is distinct from v_old.version then
    raise exception 'This expense was edited while you were reviewing it. Reload it and check again' using errcode = 'PT409';
  end if;
  if p_decision = 'rejected' and v_comments is null then
    raise exception 'Say why you''re rejecting it, so they can fix it' using errcode = 'P0001';
  end if;
  if char_length(v_comments) > 1000 then
    raise exception 'Keep the comment under 1,000 characters' using errcode = 'P0001';
  end if;

  v_event := private.writable_event(v_old.event_id);

  insert into public.expense_approvals (expense_id, reviewer_id, decision, comments)
  values (v_old.id, v_actor, p_decision, v_comments);

  update public.expenses e set
    status = p_decision,
    approved_by = case when p_decision = 'approved' then v_actor end,
    approved_at = case when p_decision = 'approved' then now() end,
    version = v_old.version + 1
  where e.id = v_old.id
  returning * into v_expense;

  v_label := '“' || v_old.title || '” (' || private.money_label(v_old.amount, v_event.currency) || ')';
  perform private.log_event_change(
    v_old.event_id, v_actor,
    case when p_decision = 'approved' then 'expense.approved' else 'expense.rejected' end,
    'expense', v_old.id,
    jsonb_build_object('status', v_old.status),
    jsonb_strip_nulls(jsonb_build_object('status', p_decision, 'comments', v_comments)),
    case when p_decision = 'approved' then 'expense_approved' else 'expense_rejected' end,
    private.member_name(v_actor) || case when p_decision = 'approved' then ' approved ' else ' rejected ' end || v_label
  );

  perform private.notify_member(
    v_old.submitted_by, v_actor,
    case when p_decision = 'approved' then 'Expense approved: ' else 'Expense rejected: ' end || v_old.title,
    private.member_name(v_actor) || case when p_decision = 'approved' then ' approved ' else ' rejected ' end
      || v_label || coalesce('. “' || v_comments || '”', '.'),
    case when p_decision = 'approved' then 'expense_approved' else 'expense_rejected' end
  );

  return v_expense;
end;
$$;

create or replace function public.approve_expense(p_expense_id uuid, p_version integer, p_comments text default null)
returns public.expenses
language sql
security definer
set search_path = ''
as $$
  select * from private.review_expense(p_expense_id, p_version, 'approved', p_comments)
$$;

create or replace function public.reject_expense(p_expense_id uuid, p_version integer, p_reason text)
returns public.expenses
language sql
security definer
set search_path = ''
as $$
  select * from private.review_expense(p_expense_id, p_version, 'rejected', p_reason)
$$;

-- ---------------------------------------------------------------------------
-- void_expense: organizer only. The row, its lines and receipts stay for the
-- history; a voided expense never counts towards balances.
-- ---------------------------------------------------------------------------

create or replace function public.void_expense(p_expense_id uuid, p_reason text default null)
returns public.expenses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old     public.expenses;
  v_expense public.expenses;
  v_event   public.events;
  v_actor   uuid;
  v_reason  text := nullif(btrim(coalesce(p_reason, '')), '');
  v_label   text;
begin
  select * into v_old from public.expenses e where e.id = p_expense_id for update;
  v_actor := case when found then private.current_member_id(v_old.event_id) end;
  if (select auth.uid()) is null or v_actor is null or not private.is_event_organizer(v_old.event_id) then
    raise exception 'Only the organizer can void expenses' using errcode = '42501';
  end if;
  if v_old.status = 'voided' then
    raise exception 'This expense is already voided' using errcode = 'P0001';
  end if;
  if char_length(v_reason) > 1000 then
    raise exception 'Keep the reason under 1,000 characters' using errcode = 'P0001';
  end if;
  v_event := private.writable_event(v_old.event_id);

  update public.expenses e set status = 'voided', version = v_old.version + 1
  where e.id = v_old.id
  returning * into v_expense;

  v_label := '“' || v_old.title || '” (' || private.money_label(v_old.amount, v_event.currency) || ')';
  perform private.log_event_change(
    v_old.event_id, v_actor, 'expense.voided', 'expense', v_old.id,
    jsonb_build_object('status', v_old.status),
    jsonb_strip_nulls(jsonb_build_object('status', 'voided', 'reason', v_reason)),
    'expense_voided',
    private.member_name(v_actor) || ' voided ' || v_label
  );
  perform private.notify_member(
    v_old.submitted_by, v_actor,
    'Expense voided: ' || v_old.title,
    private.member_name(v_actor) || ' voided ' || v_label || coalesce('. “' || v_reason || '”', '.'),
    'expense_updated'
  );
  return v_expense;
end;
$$;

-- ---------------------------------------------------------------------------
-- Receipts: the file is uploaded to storage first, then recorded here.
-- ---------------------------------------------------------------------------

-- The caller may change this expense's receipts: its submitter, the organizer or an admin.
create or replace function private.can_edit_receipts(p_expense_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.expenses e
    where e.id = p_expense_id
      and e.status <> 'voided'
      and (e.submitted_by = private.current_member_id(e.event_id)
           or private.has_event_role(e.event_id, array['organizer', 'admin']))
  )
$$;

create or replace function public.add_expense_attachment(
  p_expense_id uuid, p_storage_path text, p_file_name text, p_file_type text, p_file_size integer
)
returns public.attachments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expense    public.expenses;
  v_actor      uuid;
  v_attachment public.attachments;
  v_ext        text := lower(substring(coalesce(p_storage_path, '') from '\.([a-zA-Z]+)$'));
begin
  select * into v_expense from public.expenses e where e.id = p_expense_id for update;
  v_actor := case when found then private.current_member_id(v_expense.event_id) end;
  if (select auth.uid()) is null or v_actor is null or not private.can_edit_receipts(p_expense_id) then
    raise exception 'You can''t add receipts to this expense' using errcode = '42501';
  end if;
  perform private.writable_event(v_expense.event_id);

  if coalesce(p_storage_path, '') !~ ('^' || v_expense.event_id::text || '/' || v_expense.id::text
                                     || '/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$') then
    raise exception 'The receipt is stored in the wrong place' using errcode = 'P0001';
  end if;
  if p_file_type is null or p_file_type not in ('image/jpeg', 'image/png', 'application/pdf')
     or (p_file_type = 'image/jpeg' and v_ext not in ('jpg', 'jpeg'))
     or (p_file_type = 'image/png' and v_ext <> 'png')
     or (p_file_type = 'application/pdf' and v_ext <> 'pdf') then
    raise exception 'Receipts must be JPG, PNG or PDF files' using errcode = 'P0001';
  end if;
  if p_file_size is null or p_file_size <= 0 or p_file_size > 5242880 then
    raise exception 'Receipts can be up to 5 MB' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from storage.objects o where o.bucket_id = 'expense-receipts' and o.name = p_storage_path
  ) then
    raise exception 'The receipt upload didn''t finish. Try again' using errcode = 'P0001';
  end if;
  if (select count(*) from public.attachments a where a.expense_id = p_expense_id) >= 5 then
    raise exception 'An expense can have up to 5 receipts' using errcode = 'P0001';
  end if;

  insert into public.attachments (event_id, expense_id, uploaded_by, storage_path, file_name, file_type, file_size)
  values (v_expense.event_id, v_expense.id, v_actor, p_storage_path,
          left(coalesce(nullif(btrim(p_file_name), ''), 'receipt.' || v_ext), 255), p_file_type, p_file_size)
  returning * into v_attachment;

  perform private.log_event_change(
    v_expense.event_id, v_actor, 'expense.receipt_added', 'attachment', v_attachment.id,
    null, jsonb_build_object('expense_id', v_expense.id, 'file_name', v_attachment.file_name),
    'receipt_added', private.member_name(v_actor) || ' added a receipt to “' || v_expense.title || '”'
  );
  return v_attachment;
end;
$$;

-- Removes the record and returns the storage path; the client then deletes
-- the file (storage policy: unreferenced files only).
create or replace function public.remove_expense_attachment(p_attachment_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attachment public.attachments;
  v_title      text;
  v_actor      uuid;
begin
  select * into v_attachment from public.attachments a where a.id = p_attachment_id for update;
  v_actor := case when found then private.current_member_id(v_attachment.event_id) end;
  if (select auth.uid()) is null or v_actor is null
     or not (v_attachment.uploaded_by = v_actor or private.can_edit_receipts(v_attachment.expense_id)) then
    raise exception 'You can''t remove this receipt' using errcode = '42501';
  end if;
  perform private.writable_event(v_attachment.event_id);
  select e.title into v_title from public.expenses e where e.id = v_attachment.expense_id;

  delete from public.attachments a where a.id = v_attachment.id;

  perform private.log_event_change(
    v_attachment.event_id, v_actor, 'expense.receipt_removed', 'attachment', v_attachment.id,
    jsonb_build_object('expense_id', v_attachment.expense_id, 'file_name', v_attachment.file_name), null,
    'receipt_removed', private.member_name(v_actor) || ' removed a receipt from “' || v_title || '”'
  );
  return v_attachment.storage_path;
end;
$$;

-- Uploads: exactly {event_id}/{expense_id}/{uuid}.{ext}, into an expense that
-- isn't voided, by its submitter, the organizer or an admin (replaces the
-- broader members-upload rule from migration 6).
drop policy if exists "receipts: members upload" on storage.objects;

create policy "receipts: submitter or managers upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'expense-receipts'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$'
    and exists (
      select 1 from public.expenses e
      where e.id = ((storage.foldername(name))[2])::uuid
        and e.event_id = ((storage.foldername(name))[1])::uuid
    )
    and private.can_edit_receipts(((storage.foldername(name))[2])::uuid)
  );

-- Deletes: only files no attachment row points at (removed receipts, or an
-- upload whose record failed), by someone who may edit the expense's receipts.
create policy "receipts: remove unreferenced"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'expense-receipts'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$'
    and not exists (select 1 from public.attachments a where a.storage_path = name)
    and private.can_edit_receipts(((storage.foldername(name))[2])::uuid)
  );

grant execute on function private.can_edit_receipts(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Custom categories (spec §6.2): per user, usable in any of their events.
-- ---------------------------------------------------------------------------

create or replace function public.create_expense_category(p_name text, p_icon text default null)
returns public.expense_categories
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_name     text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_category public.expense_categories;
begin
  if v_uid is null then
    raise exception 'Sign in to add categories' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 60 then
    raise exception 'Give the category a name (up to 60 characters)' using errcode = 'P0001';
  end if;
  if p_icon is not null and p_icon !~ '^[a-z0-9-]{1,40}$' then
    raise exception 'Unknown icon' using errcode = 'P0001';
  end if;

  select * into v_category from public.expense_categories c
  where lower(c.name) = lower(v_name) and (c.is_default or c.created_by = v_uid)
  order by c.is_default desc
  limit 1;
  if found then
    return v_category; -- already there: use it instead of making a duplicate
  end if;
  if (select count(*) from public.expense_categories c where c.created_by = v_uid) >= 50 then
    raise exception 'You can have up to 50 custom categories' using errcode = 'P0001';
  end if;

  insert into public.expense_categories (name, icon, is_default, created_by)
  values (v_name, coalesce(p_icon, 'tag'), false, v_uid)
  returning * into v_category;
  return v_category;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges: signed-in users only (each function checks the caller itself).
-- ---------------------------------------------------------------------------

revoke execute on function
  private.money_value(text, text, boolean),
  private.money_label(numeric, text),
  private.allocate_shares(numeric, jsonb),
  private.expense_snapshot(uuid),
  private.writable_event(uuid),
  private.write_expense_lines(uuid, numeric, jsonb, text, jsonb, uuid[]),
  private.notify_members(uuid, text[], uuid, text, text, text),
  private.notify_member(uuid, uuid, text, text, text),
  private.usable_category(uuid),
  private.review_expense(uuid, integer, text, text)
from public, anon, authenticated;

revoke execute on function
  public.create_expense(uuid, text, numeric, uuid, date, jsonb, text, jsonb, text, text, uuid),
  public.update_expense(uuid, integer, text, numeric, uuid, date, jsonb, text, jsonb, text, text),
  public.approve_expense(uuid, integer, text),
  public.reject_expense(uuid, integer, text),
  public.void_expense(uuid, text),
  public.add_expense_attachment(uuid, text, text, text, integer),
  public.remove_expense_attachment(uuid),
  public.create_expense_category(text, text)
from public, anon;

grant execute on function
  public.create_expense(uuid, text, numeric, uuid, date, jsonb, text, jsonb, text, text, uuid),
  public.update_expense(uuid, integer, text, numeric, uuid, date, jsonb, text, jsonb, text, text),
  public.approve_expense(uuid, integer, text),
  public.reject_expense(uuid, integer, text),
  public.void_expense(uuid, text),
  public.add_expense_attachment(uuid, text, text, text, integer),
  public.remove_expense_attachment(uuid),
  public.create_expense_category(text, text)
to authenticated, service_role;
