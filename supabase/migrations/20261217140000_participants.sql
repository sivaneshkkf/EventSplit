-- EventSplit migration 9: participants and invitations (Phase 4, spec §5.4, §4).
--
-- Member model (README, "Phase 4 decisions"):
--  * Everyone in an event has an event_members row. People added by hand or
--    from contacts start as status 'invited' with user_id = null: they are in
--    the event (and, from Phase 5, in its splits) but have no account linked.
--  * Accepting an invitation links the caller's account to that same row and
--    makes it 'active', so expenses already recorded against them stay put.
--  * Members leave by status change ('left', 'removed'), never by delete.
--
-- Adds (all RPCs check the caller's role themselves and write audit_logs and
-- event_activity in the same transaction):
--  * add_event_members(event, members[])  organizer/admin; admins add participants only
--  * remove_event_member(member)           organizer: anyone but themself; admin: participants
--  * leave_event(event)                    any member except the organizer
--  * change_member_role(member, role)      organizer only; admin <-> participant
--  * transfer_ownership(member)            organizer only; the old organizer becomes an admin
--  * create_invitation(member)             organizer/admin; returns the raw token once
--  * revoke_invitation(invitation)         organizer/admin
--  * get_invitation(token)                 signed-in preview of an invitation
--  * accept_invitation(token)              links the caller to the invited member row
--  * list_event_members(event)             roster; phone/email only for managers and self
--
-- Contact details: phone and email are no longer selectable from
-- event_members directly. list_event_members shows them to the organizer and
-- admins, and to each member for their own row (spec §5.4 "subject to
-- permissions").

-- ---------------------------------------------------------------------------
-- Column-level read access on event_members: no phone or email.
-- ---------------------------------------------------------------------------

revoke select on table public.event_members from authenticated;
grant select (id, event_id, user_id, display_name, role, status, joined_at, created_at)
  on table public.event_members to authenticated;

-- ---------------------------------------------------------------------------
-- Small internal helpers (not exposed through the API).
-- ---------------------------------------------------------------------------

create or replace function private.phone_digits(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '')
$$;

create or replace function private.member_name(p_member_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select em.display_name from public.event_members em where em.id = p_member_id), 'Someone')
$$;

create or replace function private.log_event_change(
  p_event_id uuid, p_actor uuid, p_action text, p_entity_type text, p_entity_id uuid,
  p_old jsonb, p_new jsonb, p_activity_type text, p_description text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (event_id, actor_id, action, entity_type, entity_id, old_values, new_values)
  values (p_event_id, p_actor, p_action, p_entity_type, p_entity_id, p_old, p_new);
  insert into public.event_activity (event_id, actor_id, activity_type, description, metadata)
  values (p_event_id, p_actor, p_activity_type, left(p_description, 500),
          jsonb_strip_nulls(jsonb_build_object('entity_id', p_entity_id)));
$$;

revoke execute on function
  private.phone_digits(text),
  private.member_name(uuid),
  private.log_event_change(uuid, uuid, text, text, uuid, jsonb, jsonb, text, text)
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- add_event_members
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

    insert into public.event_members (event_id, user_id, display_name, phone, email, role, status)
    values (p_event_id, null, v_name, v_phone, v_email, v_role, 'invited')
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
-- remove_event_member / leave_event
-- ---------------------------------------------------------------------------

create or replace function public.remove_event_member(p_member_id uuid)
returns public.event_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target     public.event_members;
  v_actor      uuid;
  v_actor_role text;
begin
  select * into v_target from public.event_members em where em.id = p_member_id for update;
  v_actor := case when found then private.current_member_id(v_target.event_id) end;
  if (select auth.uid()) is null or v_actor is null then
    raise exception 'You can''t remove this person' using errcode = '42501';
  end if;
  select em.role into v_actor_role from public.event_members em where em.id = v_actor;

  if v_target.id = v_actor then
    raise exception 'To leave the event yourself, use Leave event' using errcode = 'P0001';
  end if;
  if v_target.role = 'organizer' then
    raise exception 'The organizer can''t be removed' using errcode = '42501';
  end if;
  if v_actor_role = 'admin' and v_target.role <> 'participant' then
    raise exception 'Admins can remove participants only' using errcode = '42501';
  end if;
  if v_actor_role not in ('organizer', 'admin') then
    raise exception 'Only the organizer or an admin can remove people' using errcode = '42501';
  end if;
  if v_target.status not in ('invited', 'active') then
    raise exception '% is no longer in this event', v_target.display_name using errcode = 'P0001';
  end if;

  update public.event_members em set status = 'removed' where em.id = v_target.id returning * into v_target;
  update public.invitations i set status = 'revoked' where i.member_id = v_target.id and i.status = 'pending';

  perform private.log_event_change(
    v_target.event_id, v_actor, 'member.removed', 'event_member', v_target.id,
    jsonb_build_object('status', 'active'), jsonb_build_object('status', 'removed'),
    'member_removed', private.member_name(v_actor) || ' removed ' || v_target.display_name
  );
  return v_target;
end;
$$;

create or replace function public.leave_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me public.event_members;
begin
  select * into v_me from public.event_members em
  where em.event_id = p_event_id and em.user_id = (select auth.uid()) and em.status = 'active'
  for update;
  if (select auth.uid()) is null or not found then
    raise exception 'You aren''t a member of this event' using errcode = '42501';
  end if;
  if v_me.role = 'organizer' then
    raise exception 'The organizer can''t leave. Make someone else the organizer first.' using errcode = 'P0001';
  end if;

  update public.event_members em set status = 'left' where em.id = v_me.id;

  perform private.log_event_change(
    p_event_id, v_me.id, 'member.left', 'event_member', v_me.id,
    jsonb_build_object('status', 'active'), jsonb_build_object('status', 'left'),
    'member_left', v_me.display_name || ' left the event'
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- change_member_role / transfer_ownership (organizer only)
-- ---------------------------------------------------------------------------

create or replace function public.change_member_role(p_member_id uuid, p_role text)
returns public.event_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.event_members;
  v_actor  uuid;
  v_old    text;
begin
  select * into v_target from public.event_members em where em.id = p_member_id for update;
  v_actor := case when found then private.current_member_id(v_target.event_id) end;
  if (select auth.uid()) is null or v_actor is null or not private.is_event_organizer(v_target.event_id) then
    raise exception 'Only the organizer can change roles' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('admin', 'participant') then
    raise exception 'Choose admin or participant. To hand over the event, make them the organizer.' using errcode = 'P0001';
  end if;
  if v_target.id = v_actor then
    raise exception 'You can''t change your own role' using errcode = 'P0001';
  end if;
  if v_target.status not in ('invited', 'active') then
    raise exception '% is no longer in this event', v_target.display_name using errcode = 'P0001';
  end if;
  if v_target.role = p_role then
    return v_target;
  end if;

  v_old := v_target.role;
  update public.event_members em set role = p_role where em.id = v_target.id returning * into v_target;
  update public.invitations i set role = p_role where i.member_id = v_target.id and i.status = 'pending';

  perform private.log_event_change(
    v_target.event_id, v_actor, 'member.role_changed', 'event_member', v_target.id,
    jsonb_build_object('role', v_old), jsonb_build_object('role', p_role),
    'member_role_changed',
    private.member_name(v_actor) || case when p_role = 'admin'
      then ' made ' || v_target.display_name || ' an admin'
      else ' changed ' || v_target.display_name || '''s role to participant' end
  );
  return v_target;
end;
$$;

create or replace function public.transfer_ownership(p_member_id uuid)
returns public.event_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.event_members;
  v_actor  uuid;
begin
  select * into v_target from public.event_members em where em.id = p_member_id for update;
  v_actor := case when found then private.current_member_id(v_target.event_id) end;
  if (select auth.uid()) is null or v_actor is null or not private.is_event_organizer(v_target.event_id) then
    raise exception 'Only the organizer can hand over the event' using errcode = '42501';
  end if;
  if v_target.id = v_actor then
    raise exception 'You''re already the organizer' using errcode = 'P0001';
  end if;
  if v_target.status <> 'active' or v_target.user_id is null then
    raise exception '% has to join with their own account before they can become the organizer', v_target.display_name
      using errcode = 'P0001';
  end if;

  -- Step down first: the partial unique index allows one active organizer.
  perform 1 from public.event_members em where em.id = v_actor for update;
  update public.event_members em set role = 'admin' where em.id = v_actor;
  update public.event_members em set role = 'organizer' where em.id = v_target.id returning * into v_target;

  perform private.log_event_change(
    v_target.event_id, v_actor, 'event.ownership_transferred', 'event_member', v_target.id,
    jsonb_build_object('organizer', v_actor), jsonb_build_object('organizer', v_target.id),
    'ownership_transferred',
    private.member_name(v_actor) || ' made ' || v_target.display_name || ' the organizer'
  );
  return v_target;
end;
$$;

-- ---------------------------------------------------------------------------
-- Invitations. The raw token (32 random bytes, base64url, 43 characters) is
-- returned once and never stored; only its SHA-256 hex is. The bytes come from
-- two gen_random_uuid() calls (pg_strong_random), 244 random bits in total,
-- so no extension is needed.
-- ---------------------------------------------------------------------------

create or replace function private.invitation_hash(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
$$;

revoke execute on function private.invitation_hash(text) from public, anon, authenticated;

create or replace function public.create_invitation(p_member_id uuid)
returns table (invitation_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_target public.event_members;
  v_actor  uuid;
  v_token  text;
  v_inv    public.invitations;
begin
  select * into v_target from public.event_members em where em.id = p_member_id for update;
  v_actor := case when found then private.current_member_id(v_target.event_id) end;
  if (select auth.uid()) is null or v_actor is null or not private.can_manage_event(v_target.event_id) then
    raise exception 'Only the organizer or an admin can create invite links' using errcode = '42501';
  end if;
  if v_target.status <> 'invited' or v_target.user_id is not null then
    raise exception '% has already joined or is no longer in this event', v_target.display_name using errcode = 'P0001';
  end if;

  -- One live link per person: a new link replaces the old one.
  update public.invitations i set status = 'revoked' where i.member_id = v_target.id and i.status = 'pending';

  v_token := rtrim(translate(encode(decode(
    replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 'hex'
  ), 'base64'), '+/', '-_'), '=');

  insert into public.invitations (event_id, member_id, invited_by, token_hash, role)
  values (v_target.event_id, v_target.id, v_actor, private.invitation_hash(v_token), v_target.role)
  returning * into v_inv;

  perform private.log_event_change(
    v_target.event_id, v_actor, 'invitation.created', 'invitation', v_inv.id,
    null, jsonb_build_object('member_id', v_target.id, 'expires_at', v_inv.expires_at),
    'invitation_created',
    private.member_name(v_actor) || ' created an invite link for ' || v_target.display_name
  );

  return query select v_inv.id, v_token, v_inv.expires_at;
end;
$$;

create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv   public.invitations;
  v_actor uuid;
begin
  select * into v_inv from public.invitations i where i.id = p_invitation_id for update;
  v_actor := case when found then private.current_member_id(v_inv.event_id) end;
  if (select auth.uid()) is null or v_actor is null or not private.can_manage_event(v_inv.event_id) then
    raise exception 'Only the organizer or an admin can cancel invite links' using errcode = '42501';
  end if;
  if v_inv.status <> 'pending' then
    raise exception 'This invite link is no longer active' using errcode = 'P0001';
  end if;

  update public.invitations i set status = 'revoked' where i.id = v_inv.id;

  perform private.log_event_change(
    v_inv.event_id, v_actor, 'invitation.revoked', 'invitation', v_inv.id,
    jsonb_build_object('status', 'pending'), jsonb_build_object('status', 'revoked'),
    'invitation_revoked',
    private.member_name(v_actor) || ' cancelled the invite link for ' || private.member_name(v_inv.member_id)
  );
end;
$$;

/**
 * What an invitation is for, so the invitee can decide before joining. Any
 * signed-in user who holds the token may see it. Returns no row for an
 * unknown token. `status` is pending, accepted, expired or revoked (a pending
 * link past its expiry reads as expired).
 */
create or replace function public.get_invitation(p_token text)
returns table (
  status          text,
  event_id        uuid,
  event_name      text,
  event_type      text,
  location        text,
  start_date      date,
  end_date        date,
  member_name     text,
  role            text,
  invited_by_name text,
  expires_at      timestamptz,
  already_member  boolean,
  accepted_by_me  boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case when i.status = 'pending' and i.expires_at <= now() then 'expired' else i.status end,
    e.id, e.name, e.event_type, e.location, e.start_date, e.end_date,
    m.display_name, i.role,
    (select inv.display_name from public.event_members inv where inv.id = i.invited_by),
    i.expires_at,
    exists (
      select 1 from public.event_members me
      where me.event_id = e.id and me.user_id = (select auth.uid()) and me.status = 'active'
    ),
    (i.status = 'accepted' and m.user_id = (select auth.uid()))
  from public.invitations i
  join public.events e on e.id = i.event_id
  join public.event_members m on m.id = i.member_id
  where (select auth.uid()) is not null
    and i.token_hash = private.invitation_hash(p_token)
$$;

create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_inv     public.invitations;
  v_member  public.event_members;
  v_profile public.profiles;
  v_event   public.events;
begin
  if v_uid is null then
    raise exception 'Sign in to accept the invitation' using errcode = '42501';
  end if;

  select * into v_inv from public.invitations i where i.token_hash = private.invitation_hash(p_token) for update;
  if not found then
    raise exception 'This invitation link isn''t valid. Ask the organizer for a new one.' using errcode = 'P0001';
  end if;

  select * into v_member from public.event_members em where em.id = v_inv.member_id for update;

  if v_inv.status = 'accepted' then
    if v_member.user_id = v_uid then
      return v_inv.event_id; -- opening the link again after joining
    end if;
    raise exception 'This invitation has already been used' using errcode = 'P0001';
  end if;
  if v_inv.status = 'revoked' then
    raise exception 'This invitation was cancelled. Ask the organizer for a new link.' using errcode = 'P0001';
  end if;
  if v_inv.status = 'expired' or v_inv.expires_at <= now() then
    raise exception 'This invitation has expired. Ask the organizer for a new link.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.event_members em
    where em.event_id = v_inv.event_id and em.user_id = v_uid and em.status = 'active'
  ) then
    raise exception 'You''re already a member of this event' using errcode = 'P0001';
  end if;
  if v_member.status <> 'invited' or v_member.user_id is not null then
    raise exception 'This invitation is no longer valid. Ask the organizer for a new link.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles p where p.id = v_uid;
  if not found then
    raise exception 'Your profile is missing. See "Backfill profiles" in the README' using errcode = 'P0001';
  end if;

  update public.event_members em
  set user_id = v_uid,
      status = 'active',
      joined_at = now(),
      email = coalesce(em.email, v_profile.email),
      phone = coalesce(em.phone, v_profile.phone)
  where em.id = v_member.id
  returning * into v_member;

  update public.invitations i set status = 'accepted', accepted_at = now() where i.id = v_inv.id;

  perform private.log_event_change(
    v_inv.event_id, v_member.id, 'invitation.accepted', 'invitation', v_inv.id,
    jsonb_build_object('status', 'invited'), jsonb_build_object('status', 'active', 'user_id', v_uid),
    'member_joined', v_member.display_name || ' joined the event'
  );

  -- Tell the organizer and whoever sent the link (spec §17).
  select * into v_event from public.events e where e.id = v_inv.event_id;
  insert into public.notifications (user_id, event_id, title, message, type)
  select distinct em.user_id, v_inv.event_id,
         left(v_member.display_name || ' joined ' || v_event.name, 200),
         'They accepted your invitation.',
         'invitation_accepted'
  from public.event_members em
  where em.event_id = v_inv.event_id
    and em.status = 'active'
    and em.user_id is not null
    and em.user_id <> v_uid
    and (em.role = 'organizer' or em.id = v_inv.invited_by);

  return v_inv.event_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- list_event_members: the roster, with contact details and invitation state
-- for the organizer and admins (and each member's own contact details).
-- ---------------------------------------------------------------------------

create or replace function public.list_event_members(p_event_id uuid)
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
  invitation_expires_at timestamptz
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
    case when v_manager then inv.expires_at end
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
-- Privileges: signed-in users only (each function checks the caller itself).
-- ---------------------------------------------------------------------------

revoke execute on function
  public.add_event_members(uuid, jsonb),
  public.remove_event_member(uuid),
  public.leave_event(uuid),
  public.change_member_role(uuid, text),
  public.transfer_ownership(uuid),
  public.create_invitation(uuid),
  public.revoke_invitation(uuid),
  public.get_invitation(text),
  public.accept_invitation(text),
  public.list_event_members(uuid)
from public, anon;

grant execute on function
  public.add_event_members(uuid, jsonb),
  public.remove_event_member(uuid),
  public.leave_event(uuid),
  public.change_member_role(uuid, text),
  public.transfer_ownership(uuid),
  public.create_invitation(uuid),
  public.revoke_invitation(uuid),
  public.get_invitation(text),
  public.accept_invitation(text),
  public.list_event_members(uuid)
to authenticated, service_role;
