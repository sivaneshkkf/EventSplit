-- Children's rates (user's request, 2026-12-24).
--
-- A person in an event is an adult or a child. A child pays a percentage of
-- what an adult pays: the event's rate (half unless the organizer changes it),
-- or their own. Whole percentages from 0 (free) to 100.
--
--  * The collection: a child is expected to contribute the default amount at
--    their rate, unless the organizer typed an amount for them (is_custom).
--  * Shares: the app sends the rate as the weight of a weighted split. Nothing
--    here changes a saved expense.
--
-- Everybody already in an event stays an adult, so no amount changes when this
-- migration runs.

alter table public.events
  add column child_rate smallint not null default 50
    constraint events_child_rate_percent check (child_rate between 0 and 100);

alter table public.event_members
  add column is_child boolean not null default false,
  add column child_rate smallint
    constraint event_members_child_rate_percent check (child_rate between 0 and 100),
  add constraint event_members_child_rate_children_only check (is_child or child_rate is null);

comment on column public.events.child_rate is 'What a child pays, as a percentage of an adult''s part.';
comment on column public.event_members.child_rate is 'This child''s own percentage; null follows the event''s.';

-- ---------------------------------------------------------------------------
-- Small helpers (not exposed through the API)
-- ---------------------------------------------------------------------------


-- What a member pays, as a percentage of a full part: 100 for adults.
create or replace function private.member_rate(p_member_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when em.is_child then coalesce(em.child_rate, e.child_rate) else 100 end::integer
  from public.event_members em
  join public.events e on e.id = em.event_id
  where em.id = p_member_id
$$;

create or replace function private.contribution_at_rate(p_amount numeric, p_rate integer)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select round(p_amount * p_rate / 100, 2)
$$;

-- "free", "50%"
create or replace function private.rate_label(p_rate integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_rate = 0 then 'free' else p_rate || '%' end
$$;

-- A percentage sent by the app: null when missing, otherwise a whole number from 0 to 100.
create or replace function private.clean_rate(p_rate text)
returns smallint
language plpgsql
immutable
set search_path = ''
as $$
begin
  if nullif(btrim(coalesce(p_rate, '')), '') is null then
    return null;
  end if;
  if btrim(p_rate) !~ '^[0-9]{1,3}$' or btrim(p_rate)::integer > 100 then
    raise exception 'A child''s rate is a whole percentage from 0 to 100' using errcode = 'P0001';
  end if;
  return btrim(p_rate)::smallint;
end;
$$;

-- Puts the expected amounts that follow the default back in step with it, each at the member's rate.
-- p_member_id: only this person. Amounts typed by the organizer stay.
create or replace function private.apply_default_contributions(p_event_id uuid, p_actor uuid, p_member_id uuid default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.member_contributions c
  set expected_amount = private.contribution_at_rate(s.default_amount, private.member_rate(c.member_id)),
      updated_by = p_actor
  from public.event_collection_settings s
  where c.event_id = p_event_id and s.event_id = p_event_id and not c.is_custom
    and (p_member_id is null or c.member_id = p_member_id)
    and c.expected_amount <> private.contribution_at_rate(s.default_amount, private.member_rate(c.member_id));
$$;

-- ---------------------------------------------------------------------------
-- The collection, at each member's rate (as in migration 14 otherwise)
-- ---------------------------------------------------------------------------


create or replace function private.ensure_contributions(p_event_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.member_contributions (event_id, member_id, expected_amount)
  select em.event_id, em.id, private.contribution_at_rate(s.default_amount, private.member_rate(em.id))
  from public.event_members em
  join public.event_collection_settings s on s.event_id = em.event_id and s.enabled
  where em.event_id = p_event_id and em.status in ('invited', 'active')
  on conflict (event_id, member_id) do nothing;
$$;

create or replace function private.member_contribution_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('invited', 'active') then
    insert into public.member_contributions (event_id, member_id, expected_amount)
    select new.event_id, new.id, private.contribution_at_rate(s.default_amount, private.member_rate(new.id))
    from public.event_collection_settings s
    where s.event_id = new.event_id and s.enabled
    on conflict (event_id, member_id) do nothing;
  end if;
  return null;
end;
$$;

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

  -- Adults who already paid more than the new default (and still follow the default). A child's own
  -- amount may end up below what they paid: the extra is settled with everything else at the end.
  select string_agg(private.member_name(c.member_id), ', ') into v_too_much
  from public.member_contributions c
  join private.member_fund_positions(p_event.id) f on f.member_id = c.member_id
  join public.event_members em on em.id = c.member_id
  where c.event_id = p_event.id and not c.is_custom and not em.is_child and f.collected > v_amount;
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

  perform private.apply_default_contributions(p_event.id, p_actor);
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

-- Sets one member's expected contribution, or (p_expected_amount null) puts them back on the default at their rate.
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
  v_rate      integer := private.member_rate(p_member_id);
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

  v_amount := case when p_expected_amount is null then private.contribution_at_rate(v_settings.default_amount, v_rate)
                   else private.money_value(p_expected_amount::text, 'The expected amount', true) end;
  select f.collected into v_collected from private.member_fund_positions(v_event_id) f where f.member_id = p_member_id;
  -- Back on a child's own rate is always possible, whatever they paid before.
  if v_amount < coalesce(v_collected, 0) and not (p_expected_amount is null and v_rate < 100) then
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

-- ---------------------------------------------------------------------------
-- add_event_members: as in migration 18, and each person may also carry
--  * is_child: true for a child;
--  * child_rate: that child's own percentage (organizer only); none follows the event's.
-- ---------------------------------------------------------------------------


create or replace function public.add_event_members(p_event_id uuid, p_members jsonb)
returns setof public.event_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := (select auth.uid());
  v_actor      uuid := private.current_member_id(p_event_id);
  v_actor_role text;
  v_item       jsonb;
  v_saved      public.member_profiles;
  v_profile_id uuid;
  v_save       boolean;
  v_person     record;
  v_other      text;
  v_role       text;
  v_is_child   boolean;
  v_child_rate smallint;
  v_row        public.event_members;
  v_names      text[] := '{}';
  v_ids        uuid[] := '{}';
  v_count      int;
begin
  if v_uid is null or v_actor is null or not private.can_manage_event(p_event_id) then
    raise exception 'Only the organizer or an admin can add participants' using errcode = '42501';
  end if;
  select em.role into v_actor_role from public.event_members em where em.id = v_actor;

  if p_members is null or jsonb_typeof(p_members) <> 'array' or jsonb_array_length(p_members) = 0 then
    raise exception 'Add at least one person' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_members) > 200 then
    raise exception 'Add at most 200 people at a time' using errcode = 'P0001';
  end if;

  -- Serialise concurrent adds to the same event, so the duplicate checks hold.
  perform 1 from public.events e where e.id = p_event_id for update;

  for v_item in select value from jsonb_array_elements(p_members) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Each person must be an object' using errcode = 'P0001';
    end if;
    v_saved := private.picked_member_profile(v_uid, v_item);
    if v_saved.id is not null then
      v_item := v_item || jsonb_build_object(
        'display_name', coalesce(nullif(btrim(coalesce(v_item ->> 'display_name', '')), ''), v_saved.full_name),
        'phone', coalesce(v_saved.phone, v_item ->> 'phone'), 'email', coalesce(v_saved.email, v_item ->> 'email'));
    end if;
    select * into v_person from private.clean_person(v_item);
    v_role := coalesce(nullif(btrim(coalesce(v_item ->> 'role', '')), ''), 'participant');
    if v_role not in ('admin', 'participant') then
      raise exception 'A new member can be an admin or a participant' using errcode = 'P0001';
    end if;
    if v_role = 'admin' and v_actor_role <> 'organizer' then
      raise exception 'Only the organizer can add admins' using errcode = '42501';
    end if;
    v_is_child := coalesce(v_item -> 'is_child' = 'true'::jsonb, false);
    v_child_rate := case when v_is_child then private.clean_rate(v_item ->> 'child_rate') end;
    if v_child_rate is not null and v_actor_role <> 'organizer' then
      raise exception 'Only the organizer can set a rate for one child' using errcode = '42501';
    end if;

    if v_saved.id is not null then
      select em.display_name into v_other from public.event_members em
      where em.event_id = p_event_id and em.status in ('invited', 'active') and em.member_profile_id = v_saved.id;
      if found then
        raise exception '% is already in this event', v_other using errcode = 'P0001';
      end if;
    end if;
    if exists (
      select 1 from public.event_members em
      where em.event_id = p_event_id and em.status in ('invited', 'active')
        and lower(btrim(em.display_name)) = lower(v_person.full_name)
    ) then
      raise exception 'Someone called "%" is already in this event. Add a surname or nickname to tell them apart.', v_person.full_name
        using errcode = 'P0001';
    end if;
    if v_person.email is not null and exists (
      select 1 from public.event_members em
      where em.event_id = p_event_id and em.status in ('invited', 'active') and lower(em.email) = v_person.email
    ) then
      raise exception '% is already in this event (same email)', v_person.full_name using errcode = 'P0001';
    end if;
    if v_person.phone is not null and exists (
      select 1 from public.event_members em
      where em.event_id = p_event_id and em.status in ('invited', 'active')
        and private.phone_key(em.phone) = private.phone_key(v_person.phone)
    ) then
      raise exception '% is already in this event (same phone number)', v_person.full_name using errcode = 'P0001';
    end if;

    -- Not picked from the saved people: link the saved person with this email or phone, or save them when asked.
    v_save := coalesce(v_item -> 'save' = 'true'::jsonb, false);
    v_profile_id := v_saved.id;
    if v_profile_id is not null and v_save then
      perform 1 from public.profiles p where p.id = v_uid for no key update;
      perform private.fill_member_profile(v_saved, v_person.phone, v_person.email, null, null);
    end if;
    if v_profile_id is null then
      select r.profile_id into v_profile_id from private.resolve_member_profile(
        v_uid, v_person.full_name, v_person.phone, v_person.email, null, null,
        v_save, false) r;
      if exists (
        select 1 from public.event_members em
        where em.event_id = p_event_id and em.status in ('invited', 'active') and em.member_profile_id = v_profile_id
      ) then
        v_profile_id := null;
      end if;
    end if;

    insert into public.event_members (
      event_id, user_id, display_name, phone, email, notes, role, status, member_profile_id, is_child, child_rate)
    values (
      p_event_id, null, v_person.full_name, v_person.phone, v_person.email, v_person.notes, v_role, 'invited',
      v_profile_id, v_is_child, v_child_rate)
    returning * into v_row;

    v_names := v_names || v_person.full_name;
    v_ids := v_ids || v_row.id;
    return next v_row;
  end loop;

  v_count := cardinality(v_names);
  perform private.log_event_change(
    p_event_id, v_actor, 'members.added', 'event_member',
    case when v_count = 1 then v_ids[1] end,
    null, jsonb_build_object('member_ids', to_jsonb(v_ids), 'names', to_jsonb(v_names)),
    'members_added',
    private.member_name(v_actor) || ' added ' ||
      case
        when v_count = 1 then v_names[1]
        when v_count = 2 then v_names[1] || ' and ' || v_names[2]
        when v_count = 3 then v_names[1] || ', ' || v_names[2] || ' and ' || v_names[3]
        else v_names[1] || ', ' || v_names[2] || ' and ' || (v_count - 2) || ' others'
      end
  );
  return;
end;
$$;

-- ---------------------------------------------------------------------------
-- list_event_members: as in migration 18, plus who is a child, their own rate and
-- the rate that applies (share_rate, 100 for adults). The return type changes, so
-- drop and create.
-- ---------------------------------------------------------------------------


drop function public.list_event_members(uuid);

create function public.list_event_members(p_event_id uuid)
returns table (
  id                    uuid,
  user_id               uuid,
  display_name          text,
  role                  text,
  status                text,
  joined_at             timestamptz,
  created_at            timestamptz,
  phone                 text,
  email                 text,
  invitation_id         uuid,
  invitation_status     text,
  invitation_expires_at timestamptz,
  notes                 text,
  member_profile_id     uuid,
  is_child              boolean,
  child_rate            integer,
  share_rate            integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_me      uuid := private.current_member_id(p_event_id);
  v_manager boolean := private.can_manage_event(p_event_id);
begin
  if v_uid is null or v_me is null then
    raise exception 'You aren''t a member of this event' using errcode = '42501';
  end if;

  return query
  select
    m.id, m.user_id, m.display_name, m.role, m.status, m.joined_at, m.created_at,
    case when v_manager or m.id = v_me then m.phone end,
    case when v_manager or m.id = v_me then m.email end,
    case when v_manager then inv.id end,
    case when v_manager then
      case when inv.status = 'pending' and inv.expires_at <= now() then 'expired' else inv.status end
    end,
    case when v_manager then inv.expires_at end,
    case when v_manager or m.id = v_me then m.notes end,
    mp.id,
    m.is_child, m.child_rate::integer, private.member_rate(m.id)
  from public.event_members m
  left join public.member_profiles mp on mp.id = m.member_profile_id and mp.owner_user_id = v_uid
  left join lateral (
    select i.id, i.status, i.expires_at
    from public.invitations i
    where i.member_id = m.id
    order by i.created_at desc
    limit 1
  ) inv on true
  where m.event_id = p_event_id
  order by
    case m.role when 'organizer' then 0 when 'admin' then 1 else 2 end,
    m.created_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- Changing it later. Organizer only: both change what people are expected to pay.
-- ---------------------------------------------------------------------------


-- Makes someone a child (p_child_rate null: at the event's rate) or an adult again.
create or replace function public.set_member_child(p_member_id uuid, p_is_child boolean, p_child_rate integer default null)
returns public.event_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_actor    uuid;
  v_member   public.event_members;
  v_old      jsonb;
  v_new      jsonb;
  v_child    boolean := coalesce(p_is_child, false);
  v_rate     smallint := case when coalesce(p_is_child, false) then private.clean_rate(p_child_rate::text) end;
begin
  select em.event_id into v_event_id from public.event_members em where em.id = p_member_id;
  if not found then
    raise exception 'Only the organizer can change who is a child' using errcode = '42501';
  end if;
  perform private.collection_event(v_event_id, array['organizer'], 'change who is a child');
  v_actor := private.current_member_id(v_event_id);

  -- Same order as the other writers: the event, then its fund.
  perform 1 from public.events e where e.id = v_event_id for update;
  perform 1 from public.event_funds f where f.event_id = v_event_id for update;
  select * into v_member from public.event_members em where em.id = p_member_id for update;
  if v_member.status not in ('invited', 'active') then
    raise exception '% is no longer in this event', v_member.display_name using errcode = 'P0001';
  end if;

  select jsonb_build_object('is_child', v_member.is_child, 'child_rate', v_member.child_rate,
                            'expected_amount', (select c.expected_amount from public.member_contributions c where c.member_id = p_member_id))
  into v_old;
  if v_member.is_child = v_child and v_member.child_rate is not distinct from v_rate then
    return v_member;
  end if;

  update public.event_members em set is_child = v_child, child_rate = v_rate
  where em.id = p_member_id
  returning * into v_member;
  perform private.apply_default_contributions(v_event_id, v_actor, p_member_id);

  select jsonb_build_object('is_child', v_child, 'child_rate', v_rate,
                            'expected_amount', (select c.expected_amount from public.member_contributions c where c.member_id = p_member_id))
  into v_new;
  perform private.log_event_change(
    v_event_id, v_actor, 'member.child_changed', 'event_member', p_member_id, v_old, v_new, 'member_child_changed',
    private.member_name(v_actor) || ' set ' || v_member.display_name
      || case when v_child then ' as a child (' || private.rate_label(private.member_rate(p_member_id)) || ')' else ' as an adult' end);
  return v_member;
end;
$$;

-- The rate for every child without their own. The change is logged by events_audit_update.
create or replace function public.set_event_child_rate(p_event_id uuid, p_rate integer)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_rate  smallint := private.clean_rate(p_rate::text);
begin
  perform private.collection_event(p_event_id, array['organizer'], 'change the children''s rate');
  if v_rate is null then
    raise exception 'Enter the children''s rate' using errcode = 'P0001';
  end if;
  select * into v_event from public.events e where e.id = p_event_id for update;
  perform 1 from public.event_funds f where f.event_id = p_event_id for update;
  if v_event.child_rate = v_rate then
    return v_event;
  end if;
  update public.events e set child_rate = v_rate where e.id = p_event_id returning * into v_event;
  perform private.apply_default_contributions(p_event_id, private.current_member_id(p_event_id));
  return v_event;
end;
$$;

-- As in the event management migration, with its own words for a new children's rate.
create or replace function public.events_audit_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old     jsonb := to_jsonb(old) - 'updated_at';
  v_new     jsonb := to_jsonb(new) - 'updated_at';
  v_changed jsonb := '{}'::jsonb;
  v_before  jsonb := '{}'::jsonb;
  v_key     text;
  v_actor   uuid := private.current_member_id(new.id);
  v_who     text;
  v_text    text;
begin
  for v_key in select jsonb_object_keys(v_new) loop
    if v_new -> v_key is distinct from v_old -> v_key then
      v_changed := v_changed || jsonb_build_object(v_key, v_new -> v_key);
      v_before := v_before || jsonb_build_object(v_key, v_old -> v_key);
    end if;
  end loop;

  if v_changed = '{}'::jsonb then
    return new;
  end if;

  select em.display_name into v_who from public.event_members em where em.id = v_actor;
  v_who := coalesce(v_who, 'The system');

  if v_changed ? 'status' and (select count(*) from jsonb_object_keys(v_changed)) = 1 then
    v_text := v_who || ' changed the status from ' || old.status || ' to ' || new.status;
  elsif v_changed ? 'status' then
    v_text := v_who || ' updated the event details and changed the status to ' || new.status;
  elsif v_changed ? 'require_expense_approval' and (select count(*) from jsonb_object_keys(v_changed)) = 1 then
    v_text := v_who || case when new.require_expense_approval
                         then ' turned expense approval on'
                         else ' turned expense approval off' end;
  elsif v_changed ? 'cover_image' and (select count(*) from jsonb_object_keys(v_changed)) = 1 then
    v_text := v_who || case when new.cover_image is null
                         then ' removed the cover image'
                         else ' changed the cover image' end;
  elsif v_changed ? 'child_rate' and (select count(*) from jsonb_object_keys(v_changed)) = 1 then
    v_text := v_who || ' set the children''s rate to ' || private.rate_label(new.child_rate);
  else
    v_text := v_who || ' updated the event details';
  end if;

  insert into public.audit_logs (event_id, actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    new.id, v_actor,
    case when v_changed ? 'status' then 'event.status_changed' else 'event.updated' end,
    'event', new.id, v_before, v_changed
  );

  insert into public.event_activity (event_id, actor_id, activity_type, description, metadata)
  values (
    new.id, v_actor,
    case when v_changed ? 'status' then 'event_status_changed' else 'event_updated' end,
    left(v_text, 500),
    jsonb_build_object('fields', (select jsonb_agg(k order by k) from jsonb_object_keys(v_changed) as k))
  );

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges: signed-in users only (each function checks the caller itself).
-- ---------------------------------------------------------------------------


revoke execute on function
  private.member_rate(uuid),
  private.contribution_at_rate(numeric, integer),
  private.rate_label(integer),
  private.clean_rate(text),
  private.apply_default_contributions(uuid, uuid, uuid)
from public, anon, authenticated;

revoke execute on function
  public.list_event_members(uuid),
  public.set_member_child(uuid, boolean, integer),
  public.set_event_child_rate(uuid, integer)
from public, anon;

grant execute on function
  public.list_event_members(uuid),
  public.set_member_child(uuid, boolean, integer),
  public.set_event_child_rate(uuid, integer)
to authenticated, service_role;
