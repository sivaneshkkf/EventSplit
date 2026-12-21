-- =============================================================================
-- Migration 17: participant details and the collection payment history
-- (EventSplit_Mobile_First_Implementation_Spec.md §6, §8)
--
--  * event_members.notes: optional notes about a participant. Not readable
--    through the table (the column grants stay as they are); the roster RPC
--    returns it to the organizer, admins and the member themselves, like
--    phone and email.
--  * add_event_members: also takes "notes".
--  * list_event_members: also returns notes (same visibility as phone/email).
--  * update_event_member: change a participant's name, phone, email and
--    notes. Same rules as removing someone: the organizer edits anyone, an
--    admin edits participants (and themselves). Duplicate checks as when adding.
--  * list_collection_payments: every collection payment of an event as its own
--    record (received and reversed), newest first. Managers see all; others
--    see only their own, the same rule as the collection_payments policy.
--
-- No money rules change. Nothing is deleted.
-- =============================================================================

alter table public.event_members
  add column notes text check (notes is null or char_length(notes) <= 500);

comment on column public.event_members.notes is
  'Optional notes about the participant. Visible to the organizer, admins and the member (list_event_members).';

-- ---------------------------------------------------------------------------
-- add_event_members: same as migration 9, plus "notes".
-- ---------------------------------------------------------------------------

create or replace function public.add_event_members(p_event_id uuid, p_members jsonb)
returns setof public.event_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor      uuid := private.current_member_id(p_event_id);
  v_actor_role text;
  v_item       jsonb;
  v_name       text;
  v_phone      text;
  v_email      text;
  v_notes      text;
  v_role       text;
  v_row        public.event_members;
  v_names      text[] := '{}';
  v_ids        uuid[] := '{}';
  v_count      int;
begin
  if (select auth.uid()) is null or v_actor is null or not private.can_manage_event(p_event_id) then
    raise exception 'Only the organizer or an admin can add participants' using errcode = '42501';
  end if;
  select em.role into v_actor_role from public.event_members em where em.id = v_actor;

  if p_members is null or jsonb_typeof(p_members) <> 'array' or jsonb_array_length(p_members) = 0 then
    raise exception 'Add at least one person' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_members) > 50 then
    raise exception 'Add at most 50 people at a time' using errcode = 'P0001';
  end if;

  -- Serialise concurrent adds to the same event, so the duplicate checks hold.
  perform 1 from public.events e where e.id = p_event_id for update;

  for v_item in select value from jsonb_array_elements(p_members) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Each person must be an object' using errcode = 'P0001';
    end if;
    v_name := btrim(coalesce(v_item ->> 'display_name', ''));
    v_phone := nullif(btrim(coalesce(v_item ->> 'phone', '')), '');
    v_email := lower(nullif(btrim(coalesce(v_item ->> 'email', '')), ''));
    v_notes := nullif(btrim(coalesce(v_item ->> 'notes', '')), '');
    v_role := coalesce(nullif(btrim(coalesce(v_item ->> 'role', '')), ''), 'participant');

    if char_length(v_name) not between 1 and 80 then
      raise exception 'Each person needs a name of 1 to 80 characters' using errcode = 'P0001';
    end if;
    if v_phone is not null and v_phone !~ '^\+?[0-9][0-9 ()-]{5,18}$' then
      raise exception '% has a phone number that isn''t valid', v_name using errcode = 'P0001';
    end if;
    if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
      raise exception '% has an email address that isn''t valid', v_name using errcode = 'P0001';
    end if;
    if v_notes is not null and char_length(v_notes) > 500 then
      raise exception 'Notes for % must be 500 characters or fewer', v_name using errcode = 'P0001';
    end if;
    if v_role not in ('admin', 'participant') then
      raise exception 'A new member can be an admin or a participant' using errcode = 'P0001';
    end if;
    if v_role = 'admin' and v_actor_role <> 'organizer' then
      raise exception 'Only the organizer can add admins' using errcode = '42501';
    end if;

    if exists (
      select 1 from public.event_members em
      where em.event_id = p_event_id and em.status in ('invited', 'active')
        and lower(btrim(em.display_name)) = lower(v_name)
    ) then
      raise exception 'Someone called "%" is already in this event. Add a surname or nickname to tell them apart.', v_name
        using errcode = 'P0001';
    end if;
    if v_email is not null and exists (
      select 1 from public.event_members em
      where em.event_id = p_event_id and em.status in ('invited', 'active') and lower(em.email) = v_email
    ) then
      raise exception '% is already in this event (same email)', v_name using errcode = 'P0001';
    end if;
    if v_phone is not null and exists (
      select 1 from public.event_members em
      where em.event_id = p_event_id and em.status in ('invited', 'active')
        and private.phone_digits(em.phone) = private.phone_digits(v_phone)
    ) then
      raise exception '% is already in this event (same phone number)', v_name using errcode = 'P0001';
    end if;

    insert into public.event_members (event_id, user_id, display_name, phone, email, notes, role, status)
    values (p_event_id, null, v_name, v_phone, v_email, v_notes, v_role, 'invited')
    returning * into v_row;

    v_names := v_names || v_name;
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
-- list_event_members: plus notes. The return type changes, so drop and create.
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
  notes                 text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me      uuid := private.current_member_id(p_event_id);
  v_manager boolean := private.can_manage_event(p_event_id);
begin
  if (select auth.uid()) is null or v_me is null then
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
    case when v_manager or m.id = v_me then m.notes end
  from public.event_members m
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
-- update_event_member
-- ---------------------------------------------------------------------------

create or replace function public.update_event_member(
  p_member_id uuid, p_display_name text, p_phone text, p_email text, p_notes text
)
returns public.event_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target     public.event_members;
  v_actor      uuid;
  v_actor_role text;
  v_name       text := btrim(coalesce(p_display_name, ''));
  v_phone      text := nullif(btrim(coalesce(p_phone, '')), '');
  v_email      text := lower(nullif(btrim(coalesce(p_email, '')), ''));
  v_notes      text := nullif(btrim(coalesce(p_notes, '')), '');
  v_old        jsonb;
  v_new        jsonb;
begin
  select * into v_target from public.event_members em where em.id = p_member_id;
  v_actor := case when found then private.current_member_id(v_target.event_id) end;
  if (select auth.uid()) is null or v_actor is null then
    raise exception 'You can''t edit this person' using errcode = '42501';
  end if;
  select em.role into v_actor_role from public.event_members em where em.id = v_actor;
  if v_actor_role not in ('organizer', 'admin') then
    raise exception 'Only the organizer or an admin can edit participants' using errcode = '42501';
  end if;
  if v_actor_role = 'admin' and v_target.role <> 'participant' and v_target.id <> v_actor then
    raise exception 'Admins can edit participants only' using errcode = '42501';
  end if;
  if v_target.status not in ('invited', 'active') then
    raise exception '% is no longer in this event', v_target.display_name using errcode = 'P0001';
  end if;
  perform private.writable_event(v_target.event_id);

  if char_length(v_name) not between 1 and 80 then
    raise exception 'Enter a name of 1 to 80 characters' using errcode = 'P0001';
  end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9][0-9 ()-]{5,18}$' then
    raise exception 'That phone number isn''t valid' using errcode = 'P0001';
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    raise exception 'That email address isn''t valid' using errcode = 'P0001';
  end if;
  if v_notes is not null and char_length(v_notes) > 500 then
    raise exception 'Notes must be 500 characters or fewer' using errcode = 'P0001';
  end if;

  -- Serialise with add_event_members, so the duplicate checks hold.
  perform 1 from public.events e where e.id = v_target.event_id for update;

  if exists (
    select 1 from public.event_members em
    where em.event_id = v_target.event_id and em.id <> v_target.id and em.status in ('invited', 'active')
      and lower(btrim(em.display_name)) = lower(v_name)
  ) then
    raise exception 'Someone called "%" is already in this event. Add a surname or nickname to tell them apart.', v_name
      using errcode = 'P0001';
  end if;
  if v_email is not null and exists (
    select 1 from public.event_members em
    where em.event_id = v_target.event_id and em.id <> v_target.id and em.status in ('invited', 'active')
      and lower(em.email) = v_email
  ) then
    raise exception 'Someone else in this event has that email' using errcode = 'P0001';
  end if;
  if v_phone is not null and exists (
    select 1 from public.event_members em
    where em.event_id = v_target.event_id and em.id <> v_target.id and em.status in ('invited', 'active')
      and private.phone_digits(em.phone) = private.phone_digits(v_phone)
  ) then
    raise exception 'Someone else in this event has that phone number' using errcode = 'P0001';
  end if;

  v_old := jsonb_build_object('display_name', v_target.display_name, 'phone', v_target.phone,
                              'email', v_target.email, 'notes', v_target.notes);
  v_new := jsonb_build_object('display_name', v_name, 'phone', v_phone, 'email', v_email, 'notes', v_notes);
  if v_old = v_new then
    return v_target;
  end if;

  update public.event_members em
  set display_name = v_name, phone = v_phone, email = v_email, notes = v_notes
  where em.id = v_target.id
  returning * into v_target;

  perform private.log_event_change(
    v_target.event_id, v_actor, 'member.updated', 'event_member', v_target.id,
    v_old, v_new, 'member_updated',
    private.member_name(v_actor) || ' updated the details of ' || v_name
  );
  return v_target;
end;
$$;

-- ---------------------------------------------------------------------------
-- list_collection_payments
-- ---------------------------------------------------------------------------

create or replace function public.list_collection_payments(p_event_id uuid)
returns table (
  id uuid, member_id uuid, member_name text, amount numeric, payment_method text, reference_number text,
  payment_date date, notes text, status text, receipt_path text, recorded_by_name text, created_at timestamptz,
  reversed_by_name text, reversed_at timestamptz, reversal_reason text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me      uuid := private.current_member_id(p_event_id);
  v_manager boolean := private.can_manage_event(p_event_id);
begin
  if (select auth.uid()) is null or v_me is null then
    raise exception 'Only members of this event can see its collection' using errcode = '42501';
  end if;
  return query
  select cp.id, cp.member_id, private.member_name(cp.member_id), cp.amount, cp.payment_method,
         cp.reference_number, cp.payment_date, cp.notes, cp.status, cp.receipt_path,
         private.member_name(cp.recorded_by), cp.created_at,
         case when cp.reversed_by is not null then private.member_name(cp.reversed_by) end,
         cp.reversed_at, cp.reversal_reason
  from public.collection_payments cp
  where cp.event_id = p_event_id and (v_manager or cp.member_id = v_me)
  order by cp.payment_date desc, cp.created_at desc, cp.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges: signed-in users only (each function checks the caller itself).
-- ---------------------------------------------------------------------------

revoke execute on function
  public.list_event_members(uuid),
  public.update_event_member(uuid, text, text, text, text),
  public.list_collection_payments(uuid)
from public, anon;

grant execute on function
  public.list_event_members(uuid),
  public.update_event_member(uuid, text, text, text, text),
  public.list_collection_payments(uuid)
to authenticated, service_role;
