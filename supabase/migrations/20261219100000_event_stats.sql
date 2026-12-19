-- =============================================================================
-- Landing page and event cards: per-event money and member totals in one call
--
-- get_my_event_stats() returns, for every event the caller is an active member
-- of, the figures the landing page and its event cards show, so the browser
-- never downloads every payment and expense to add them up:
--   member_count        invited + active members (memberships)
--   collection_enabled  an initial collection is set up
--   collected           collection payments received (reversed ones excluded;
--                       offline drafts never reach the server, so never counted)
--   pending_collection  what invited/active members still owe the collection
--   expense_total       approved expenses, each counted once whoever paid it
--   expense_count       approved expenses
--   personal_paid       part of expense_total paid by members themselves
--   fund_paid           part of expense_total paid from the event fund
--   fund_balance        the fund's balance from its ledger, or null without a fund
-- plus unique_people: distinct people across those events (members with an
-- account counted once; invited people without one, once per event).
--
-- Amounts stay per event, in the event's currency: the browser adds them up per
-- currency and never mixes currencies. Read-only, no new tables or policies.
-- =============================================================================

create or replace function public.get_my_event_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_result jsonb;
begin
  if v_user is null then
    raise exception 'Sign in to see your events' using errcode = '42501';
  end if;

  with mine as (
    select e.id as event_id, e.currency
    from public.event_members em
    join public.events e on e.id = em.event_id
    where em.user_id = v_user and em.status = 'active'
  ),
  received as (
    select cp.event_id, cp.member_id, sum(cp.amount) as amount
    from public.collection_payments cp
    join mine m on m.event_id = cp.event_id
    where cp.status = 'received'
    group by cp.event_id, cp.member_id
  ),
  approved_payments as (
    select x.event_id, p.source, sum(p.amount) as amount
    from public.expenses x
    join mine m on m.event_id = x.event_id
    join public.expense_payments p on p.expense_id = x.id
    where x.status = 'approved'
    group by x.event_id, p.source
  ),
  per_event as (
    select
      m.event_id,
      m.currency,
      (select count(*)::integer from public.event_members x
        where x.event_id = m.event_id and x.status in ('invited', 'active')) as member_count,
      exists (select 1 from public.event_collection_settings s
        where s.event_id = m.event_id and s.enabled) as collection_enabled,
      coalesce((select sum(r.amount) from received r where r.event_id = m.event_id), 0) as collected,
      coalesce((
        select sum(greatest(c.expected_amount - coalesce(r.amount, 0), 0))
        from public.member_contributions c
        join public.event_members x on x.id = c.member_id and x.status in ('invited', 'active')
        left join received r on r.event_id = c.event_id and r.member_id = c.member_id
        where c.event_id = m.event_id
          and exists (select 1 from public.event_collection_settings s
            where s.event_id = m.event_id and s.enabled)
      ), 0) as pending_collection,
      coalesce((select sum(x.amount) from public.expenses x
        where x.event_id = m.event_id and x.status = 'approved'), 0) as expense_total,
      (select count(*)::integer from public.expenses x
        where x.event_id = m.event_id and x.status = 'approved') as expense_count,
      coalesce((select sum(a.amount) from approved_payments a
        where a.event_id = m.event_id and a.source = 'member'), 0) as personal_paid,
      coalesce((select sum(a.amount) from approved_payments a
        where a.event_id = m.event_id and a.source = 'fund'), 0) as fund_paid,
      case when exists (select 1 from public.event_funds f where f.event_id = m.event_id)
           then private.fund_balance(m.event_id) end as fund_balance
    from mine m
  )
  select jsonb_build_object(
    'events', coalesce((select jsonb_agg(to_jsonb(pe) order by pe.event_id) from per_event pe), '[]'::jsonb),
    'unique_people', (
      select count(distinct coalesce(x.user_id::text, x.id::text))::integer
      from public.event_members x
      join mine m on m.event_id = x.event_id
      where x.status in ('invited', 'active')
    )
  ) into v_result;

  return v_result;
end;
$$;

comment on function public.get_my_event_stats() is
  'Per-event member, collection, expense and fund totals for the caller''s events (landing page and event cards).';

revoke execute on function public.get_my_event_stats() from public, anon;
grant execute on function public.get_my_event_stats() to authenticated, service_role;
