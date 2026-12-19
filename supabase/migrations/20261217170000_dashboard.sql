-- EventSplit Phase 7: dashboard statistics (spec §5.2, §19).
--
--   get_my_dashboard()  everything the dashboard shows, across the caller's
--                       events, in one round trip
--
-- "The caller's events" are the events where they are an active member, the
-- same set list_my_events returns. Event reports (spec §10) need no new SQL:
-- they are built from data members can already read (expenses, balances,
-- settlements), by the same rules as the screens.
--
-- Money is never added up across currencies: every amount comes with its
-- currency, and the app shows each currency on its own.
--
-- "Your spending" on the dashboard is the caller's share of approved
-- expenses (what the trip cost them), not what the whole group spent; the
-- group total is returned as well. Monthly totals cover every month with an
-- expense (trips are often dated ahead); the app picks the window to show.

create or replace function public.get_my_dashboard()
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
    raise exception 'Sign in to see your dashboard' using errcode = '42501';
  end if;

  with mine as (
    select em.id as member_id, e.id as event_id, e.name as event_name, e.currency
    from public.event_members em
    join public.events e on e.id = em.event_id
    where em.user_id = v_user and em.status = 'active'
  ),
  approved as (
    select x.id, x.event_id, x.category_id, x.expense_date, x.amount, m.currency, m.member_id
    from public.expenses x
    join mine m on m.event_id = x.event_id
    where x.status = 'approved'
  ),
  my_shares as (
    select a.*, s.share_amount
    from approved a
    join public.expense_splits s on s.expense_id = a.id and s.member_id = a.member_id
  ),
  balances as (
    select m.currency, b.net
    from mine m
    cross join lateral private.event_balances(m.event_id) b
    where b.member_id = m.member_id
  ),
  currencies as (
    select distinct m.currency from mine m
  ),
  totals as (
    select c.currency,
           coalesce((select sum(a.amount) from approved a where a.currency = c.currency), 0) as total_spent,
           coalesce((select sum(s.share_amount) from my_shares s where s.currency = c.currency), 0) as my_share,
           coalesce((select sum(-b.net) from balances b where b.currency = c.currency and b.net < 0), 0) as to_pay,
           coalesce((select sum(b.net) from balances b where b.currency = c.currency and b.net > 0), 0) as to_receive
    from currencies c
  )
  select jsonb_build_object(
    'totals', coalesce((select jsonb_agg(to_jsonb(t) order by t.total_spent desc, t.currency) from totals t), '[]'::jsonb),

    'categories', coalesce((
      select jsonb_agg(jsonb_build_object(
               'currency', g.currency, 'category_id', g.category_id, 'name', c.name, 'icon', c.icon, 'amount', g.amount)
             order by g.currency, g.amount desc, c.name)
      from (
        select s.currency, s.category_id, sum(s.share_amount) as amount
        from my_shares s
        group by s.currency, s.category_id
      ) g
      join public.expense_categories c on c.id = g.category_id
    ), '[]'::jsonb),

    'monthly', coalesce((
      select jsonb_agg(jsonb_build_object('currency', g.currency, 'month', g.month, 'amount', g.amount)
             order by g.currency, g.month)
      from (
        select s.currency, to_char(date_trunc('month', s.expense_date), 'YYYY-MM') as month, sum(s.share_amount) as amount
        from my_shares s
        group by 1, 2
      ) g
    ), '[]'::jsonb),

    'recent_expenses', coalesce((
      select jsonb_agg(r order by r.created_at desc)
      from (
        select x.id, x.event_id, m.event_name, m.currency, x.title, x.amount, x.status, x.expense_date, x.created_at,
               c.icon as category_icon, c.name as category_name,
               (select s.share_amount from public.expense_splits s
                 where s.expense_id = x.id and s.member_id = m.member_id) as my_share
        from public.expenses x
        join mine m on m.event_id = x.event_id
        join public.expense_categories c on c.id = x.category_id
        where x.status <> 'voided'
        order by x.created_at desc
        limit 6
      ) r
    ), '[]'::jsonb),

    'pending_settlements', coalesce((
      select jsonb_agg(p order by p.created_at desc)
      from (
        select st.id, st.event_id, m.event_name, m.currency, st.amount, st.created_at,
               case when st.from_member_id = m.member_id then 'pay' else 'receive' end as direction,
               private.member_name(st.from_member_id) as from_name,
               private.member_name(st.to_member_id) as to_name
        from public.settlements st
        join mine m on m.event_id = st.event_id
        where st.status = 'pending' and m.member_id in (st.from_member_id, st.to_member_id)
        order by st.created_at desc
        limit 10
      ) p
    ), '[]'::jsonb),

    'recent_activity', coalesce((
      select jsonb_agg(a order by a.created_at desc)
      from (
        select ea.id, ea.event_id, m.event_name, ea.activity_type, ea.description, ea.created_at
        from public.event_activity ea
        join mine m on m.event_id = ea.event_id
        order by ea.created_at desc
        limit 8
      ) a
    ), '[]'::jsonb)
  )
  into v_result;

  return v_result;
end;
$$;

comment on function public.get_my_dashboard() is
  'Dashboard statistics across the caller''s active memberships, per currency.';

revoke execute on function public.get_my_dashboard() from public, anon;
grant execute on function public.get_my_dashboard() to authenticated, service_role;
