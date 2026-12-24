-- =============================================================================
-- One link for everyone (event join link), with approval
--
-- A manager shares one link with the whole group. Whoever opens it signs in,
-- picks their own name from the people already added, and waits. The organizer
-- or an admin approves the request; only then is the account linked to that
-- person. Personal invite links (invitations) keep working as before.
--
--  * event_join_links: at most one live link per event. The link alone gives
--    no access: it shows the event's name, dates and place, and the names that
--    nobody has taken yet, to a signed-in user. Because it is meant to be
--    shared again and again, the token itself is kept so managers can copy it
--    later (personal invitations store only a hash).
--  * join_requests: who asked to join as whom, and the answer.
--  * Neither table can be read or written directly; RPCs only.
--  * Notification types join_requested (to managers) and join_answered (to the
--    person who asked).
--
-- Callable by signed-in users (each checks the caller itself):
--   managers:  get_event_join_link, create_event_join_link,
--              disable_event_join_link, list_join_requests,
--              approve_join_requests, reject_join_request
--   the guest: get_join_link, request_to_join, cancel_join_request
-- =============================================================================

create table public.event_join_links (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  token       text not null check (token ~ '^[A-Za-z0-9_-]{43}$'),
  created_by  uuid,
  created_at  timestamptz not null default now(),
  revoked_at  timestamptz,
  constraint event_join_links_token_key unique (token),
  constraint event_join_links_created_by_fk foreign key (event_id, created_by)
    references public.event_members (event_id, id)
);

comment on table public.event_join_links is
  'The link an event''s managers share with everybody. Opening it lets a signed-in user ask to join; it gives no access by itself.';

create unique index event_join_links_one_live on public.event_join_links (event_id) where revoked_at is null;
create index event_join_links_event_id_idx on public.event_join_links (event_id);

create table public.join_requests (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  -- The person (added by a manager) they say they are.
  member_id   uuid not null,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  -- The manager who answered. Null when withdrawn, or closed because the name was taken or removed.
  decided_by  uuid,
  constraint join_requests_member_fk foreign key (event_id, member_id)
    references public.event_members (event_id, id) on delete cascade,
  constraint join_requests_decided_by_fk foreign key (event_id, decided_by)
    references public.event_members (event_id, id),
  constraint join_requests_decided_state check ((status = 'pending') = (decided_at is null))
);

comment on table public.join_requests is
  'Requests made through an event''s join link: this account says it is this participant. A manager approves or rejects.';

create unique index join_requests_one_pending_per_user on public.join_requests (event_id, user_id)
  where status = 'pending';
create index join_requests_event_status_idx on public.join_requests (event_id, status);
create index join_requests_member_id_idx on public.join_requests (member_id);
create index join_requests_user_id_idx on public.join_requests (user_id);

-- RLS on, no policies: nobody reads or writes these directly.
alter table public.event_join_links enable row level security;
alter table public.join_requests enable row level security;
revoke all on table public.event_join_links, public.join_requests from anon, authenticated;
grant all on table public.event_join_links, public.join_requests to service_role;

-- ---------------------------------------------------------------------------
-- Notification types
-- ---------------------------------------------------------------------------

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'event_invitation', 'invitation_accepted', 'participant_joined', 'join_requested', 'join_answered',
  'expense_submitted', 'expense_approved', 'expense_rejected', 'expense_updated', 'settlement_requested',
  'settlement_confirmed', 'settlement_rejected', 'event_completed'));

create or replace function private.valid_notification_preferences(p_prefs jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_prefs) = 'object'
     and not exists (
       select 1
       from jsonb_each(p_prefs) as pref (key, value)
       where jsonb_typeof(pref.value) <> 'boolean'
          or pref.key not in (
            'event_invitation', 'invitation_accepted', 'participant_joined', 'join_requested', 'join_answered',
            'expense_submitted', 'expense_approved', 'expense_rejected', 'expense_updated', 'settlement_requested',
            'settlement_confirmed', 'settlement_rejected', 'event_completed')
     );
$$;

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

-- The event, if the caller manages it and it is still open; an error otherwise.
create or replace function private.joinable_event(p_event_id uuid, p_doing text)
returns public.events
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  if (select auth.uid()) is null or not private.can_manage_event(p_event_id) then
    raise exception 'Only the organizer or an admin can %', p_doing using errcode = '42501';
  end if;
  select * into v_event from public.events e where e.id = p_event_id;
  if v_event.status in ('cancelled', 'archived') then
    raise exception 'This event is %, so nobody new can join', v_event.status using errcode = 'P0001';
  end if;
  return v_event;
end;
$$;

-- Once a name is taken or removed, open requests for it are closed; once an
-- account is in the event, its own open requests are closed too.
create or replace function private.close_join_requests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_name text;
begin
  if new.status <> 'invited' or new.user_id is not null then
    select e.name into v_event_name from public.events e where e.id = new.event_id;
    with closed as (
      update public.join_requests r
      set status = case when r.user_id = new.user_id then 'cancelled' else 'rejected' end, decided_at = now()
      where r.member_id = new.id and r.status = 'pending'
      returning r.user_id, r.status
    )
    insert into public.notifications (user_id, title, message, type)
    select c.user_id,
           left('Choose your name again for ' || v_event_name, 200),
           left(new.display_name || ' isn''t available any more. Open the event''s link again and pick your name.', 2000),
           'join_answered'
    from closed c
    where c.status = 'rejected';
  end if;
  if new.status = 'active' and new.user_id is not null then
    update public.join_requests r
    set status = 'cancelled', decided_at = now()
    where r.event_id = new.event_id and r.user_id = new.user_id and r.status = 'pending';
  end if;
  return null;
end;
$$;

create trigger event_members_close_join_requests
  after update of status, user_id on public.event_members
  for each row
  when (new.status is distinct from old.status or new.user_id is distinct from old.user_id)
  execute function private.close_join_requests();

-- ---------------------------------------------------------------------------
-- The link (organizer and admins)
-- ---------------------------------------------------------------------------

-- The event's live link, or no row.
create or replace function public.get_event_join_link(p_event_id uuid)
returns table (token text, created_at timestamptz, created_by_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if (select auth.uid()) is null or not private.can_manage_event(p_event_id) then
    raise exception 'Only the organizer or an admin can see the event''s link' using errcode = '42501';
  end if;
  return query
    select l.token, l.created_at,
           (select m.display_name from public.event_members m where m.id = l.created_by)
    from public.event_join_links l
    where l.event_id = p_event_id and l.revoked_at is null;
end;
$$;

-- Makes the event's link, replacing the one before (which stops working at once).
create or replace function public.create_event_join_link(p_event_id uuid)
returns table (token text, created_at timestamptz, created_by_name text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_actor uuid;
  v_link  public.event_join_links;
begin
  perform private.joinable_event(p_event_id, 'share the event''s link');
  v_actor := private.current_member_id(p_event_id);
  perform 1 from public.events e where e.id = p_event_id for update; -- two managers at once: one after the other

  update public.event_join_links l set revoked_at = now() where l.event_id = p_event_id and l.revoked_at is null;

  insert into public.event_join_links (event_id, token, created_by)
  values (
    p_event_id,
    rtrim(translate(encode(decode(
      replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 'hex'
    ), 'base64'), '+/', '-_'), '='),
    v_actor
  )
  returning * into v_link;

  perform private.log_event_change(
    p_event_id, v_actor, 'join_link.created', 'event_join_link', v_link.id, null, null,
    'invitation_created', private.member_name(v_actor) || ' created a link for everyone to join'
  );
  return query select v_link.token, v_link.created_at, private.member_name(v_actor);
end;
$$;

-- Turns the link off. Requests already made stay, to be answered.
create or replace function public.disable_event_join_link(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_id    uuid;
begin
  v_actor := private.current_member_id(p_event_id);
  if (select auth.uid()) is null or v_actor is null or not private.can_manage_event(p_event_id) then
    raise exception 'Only the organizer or an admin can turn off the event''s link' using errcode = '42501';
  end if;
  update public.event_join_links l set revoked_at = now()
  where l.event_id = p_event_id and l.revoked_at is null
  returning l.id into v_id;
  if v_id is null then
    raise exception 'The event''s link is already off' using errcode = 'P0001';
  end if;
  perform private.log_event_change(
    p_event_id, v_actor, 'join_link.disabled', 'event_join_link', v_id, null, null,
    'invitation_revoked', private.member_name(v_actor) || ' turned off the link for everyone'
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- The person who opened the link
-- ---------------------------------------------------------------------------

/**
 * What the link is for, for the signed-in user who opened it. Null for an
 * unknown token. Shows no contact details and no money.
 *   status: open, off (turned off or replaced) or closed (event cancelled or archived)
 *   request: the caller's latest request in this event, if any
 *   people: names nobody has taken yet, without children; only while the caller can ask
 */
create or replace function public.get_join_link(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_link    public.event_join_links;
  v_event   public.events;
  v_status  text;
  v_member  boolean;
begin
  if v_uid is null then
    raise exception 'Sign in to open this link' using errcode = '42501';
  end if;
  select * into v_link from public.event_join_links l where l.token = p_token;
  if not found then
    return null;
  end if;
  select * into v_event from public.events e where e.id = v_link.event_id;
  v_status := case
    when v_event.status in ('cancelled', 'archived') then 'closed'
    when v_link.revoked_at is not null then 'off'
    else 'open' end;
  v_member := private.is_event_member(v_event.id);

  return jsonb_build_object(
    'status', v_status,
    'event_id', v_event.id,
    'event_name', v_event.name,
    'event_type', v_event.event_type,
    'location', v_event.location,
    'start_date', v_event.start_date,
    'end_date', v_event.end_date,
    'organizer_name', (
      select m.display_name from public.event_members m
      where m.event_id = v_event.id and m.role = 'organizer' and m.status = 'active'),
    'already_member', v_member,
    'request', (
      select jsonb_build_object(
        'id', r.id, 'status', r.status, 'member_id', r.member_id, 'member_name', m.display_name,
        'created_at', r.created_at)
      from public.join_requests r
      join public.event_members m on m.id = r.member_id
      where r.event_id = v_event.id and r.user_id = v_uid
      order by r.created_at desc, r.id
      limit 1),
    'people', case when v_status = 'open' and not v_member then (
      select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name)
                                order by lower(m.display_name), m.id), '[]'::jsonb)
      from public.event_members m
      where m.event_id = v_event.id and m.status = 'invited' and m.user_id is null and not m.is_child)
      else '[]'::jsonb end
  );
end;
$$;

-- "I'm this person": asks the managers to let the caller in. Asking for another
-- name replaces the open request. Returns the request's id.
create or replace function public.request_to_join(p_token text, p_member_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_link    public.event_join_links;
  v_event   public.events;
  v_member  public.event_members;
  v_profile public.profiles;
  v_open    public.join_requests;
  v_id      uuid;
begin
  if v_uid is null then
    raise exception 'Sign in to join' using errcode = '42501';
  end if;
  select * into v_link from public.event_join_links l where l.token = p_token;
  if not found then
    raise exception 'This link isn''t valid. Ask the organizer for a new one.' using errcode = 'P0001';
  end if;
  select * into v_event from public.events e where e.id = v_link.event_id;
  if v_event.status in ('cancelled', 'archived') then
    raise exception 'This event is %, so nobody new can join', v_event.status using errcode = 'P0001';
  end if;
  if v_link.revoked_at is not null then
    raise exception 'This link was turned off. Ask the organizer for the new one.' using errcode = 'P0001';
  end if;

  -- One request at a time per account.
  select * into v_profile from public.profiles p where p.id = v_uid for update;
  if not found then
    raise exception 'Your profile is missing. See "Backfill profiles" in the README' using errcode = 'P0001';
  end if;
  if private.is_event_member(v_event.id) then
    raise exception 'You''re already a member of this event' using errcode = 'P0001';
  end if;

  select * into v_member from public.event_members em
  where em.id = p_member_id and em.event_id = v_event.id for share;
  if not found or v_member.status <> 'invited' or v_member.user_id is not null or v_member.is_child then
    raise exception 'That name isn''t available any more. Choose your name again.' using errcode = 'P0001';
  end if;

  select * into v_open from public.join_requests r
  where r.event_id = v_event.id and r.user_id = v_uid and r.status = 'pending';
  if found and v_open.member_id = v_member.id then
    return v_open.id; -- tapped twice
  end if;
  if (select count(*) from public.join_requests r
      where r.event_id = v_event.id and r.user_id = v_uid and r.created_at > now() - interval '1 day') >= 5 then
    raise exception 'You''ve asked to join several times today. Ask the organizer to help you.' using errcode = 'P0001';
  end if;

  update public.join_requests r set status = 'cancelled', decided_at = now()
  where r.event_id = v_event.id and r.user_id = v_uid and r.status = 'pending';

  insert into public.join_requests (event_id, member_id, user_id)
  values (v_event.id, v_member.id, v_uid)
  returning id into v_id;

  perform private.notify_members(
    v_event.id, array['organizer', 'admin'], null,
    left(coalesce(nullif(btrim(v_profile.full_name), ''), 'Someone') || ' asks to join ' || v_event.name, 200),
    'As ' || v_member.display_name || '. Approve or decline it on the Participants page.',
    'join_requested'
  );
  return v_id;
end;
$$;

-- Takes back the caller's own open request.
create or replace function public.cancel_join_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.join_requests r set status = 'cancelled', decided_at = now()
  where r.id = p_request_id and r.user_id = (select auth.uid()) and r.status = 'pending';
  if not found then
    raise exception 'This request was already answered' using errcode = 'P0001';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Answering (organizer and admins)
-- ---------------------------------------------------------------------------

-- Open requests, oldest first, with the name and email of the account that asked.
create or replace function public.list_join_requests(p_event_id uuid)
returns table (
  id              uuid,
  member_id       uuid,
  member_name     text,
  member_role     text,
  requester_name  text,
  requester_email text,
  created_at      timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if (select auth.uid()) is null or not private.can_manage_event(p_event_id) then
    raise exception 'Only the organizer or an admin can see who asked to join' using errcode = '42501';
  end if;
  return query
    select r.id, r.member_id, m.display_name, m.role, p.full_name, p.email, r.created_at
    from public.join_requests r
    join public.event_members m on m.id = r.member_id
    join public.profiles p on p.id = r.user_id
    where r.event_id = p_event_id and r.status = 'pending'
    order by r.created_at, r.id;
end;
$$;

/**
 * Lets people in: links each account to the person it asked to be, with that
 * person's collection, expenses and shares. All in one transaction. Requests
 * that were withdrawn or answered in the meantime are skipped; returns how
 * many were approved.
 */
create or replace function public.approve_join_requests(p_event_id uuid, p_request_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event   public.events;
  v_actor   uuid;
  v_req     public.join_requests;
  v_member  public.event_members;
  v_profile public.profiles;
  v_twice   text;
  v_count   integer := 0;
begin
  v_event := private.joinable_event(p_event_id, 'approve who joins');
  v_actor := private.current_member_id(p_event_id);

  -- Members first, then requests: the same order as removing someone.
  perform 1 from public.event_members em
  where em.event_id = p_event_id and em.id in (
    select r.member_id from public.join_requests r
    where r.event_id = p_event_id and r.id = any (p_request_ids) and r.status = 'pending')
  order by em.id
  for update;

  select private.member_name(r.member_id) into v_twice
  from public.join_requests r
  where r.event_id = p_event_id and r.id = any (p_request_ids) and r.status = 'pending'
  group by r.member_id having count(*) > 1
  limit 1;
  if v_twice is not null then
    raise exception 'More than one person asked to join as %. Approve only the right one.', v_twice using errcode = 'P0001';
  end if;

  for v_req in
    select * from public.join_requests r
    where r.event_id = p_event_id and r.id = any (p_request_ids) and r.status = 'pending'
    order by r.created_at, r.id
    for update
  loop
    select * into v_member from public.event_members em where em.id = v_req.member_id;
    if v_member.status <> 'invited' or v_member.user_id is not null then
      raise exception '% has already joined or is no longer in this event', v_member.display_name using errcode = 'P0001';
    end if;
    if v_member.role <> 'participant' and not private.is_event_organizer(p_event_id) then
      raise exception 'Only the organizer can approve %, who will be an admin', v_member.display_name using errcode = '42501';
    end if;
    if exists (
      select 1 from public.event_members em
      where em.event_id = p_event_id and em.user_id = v_req.user_id and em.status = 'active'
    ) then
      raise exception 'The person asking to join as % is already in this event', v_member.display_name using errcode = 'P0001';
    end if;
    select * into v_profile from public.profiles p where p.id = v_req.user_id;

    update public.join_requests r set status = 'approved', decided_at = now(), decided_by = v_actor where r.id = v_req.id;

    -- As accept_invitation does. The triggers tell the participants, and close other requests for this name.
    update public.event_members em
    set user_id = v_req.user_id,
        status = 'active',
        joined_at = now(),
        email = coalesce(em.email, v_profile.email),
        phone = coalesce(em.phone, v_profile.phone)
    where em.id = v_member.id;

    -- A personal link for the same person is no longer needed.
    update public.invitations i set status = 'revoked' where i.member_id = v_member.id and i.status = 'pending';

    perform private.log_event_change(
      p_event_id, v_actor, 'join_request.approved', 'join_request', v_req.id,
      jsonb_build_object('status', 'invited'),
      jsonb_build_object('status', 'active', 'member_id', v_member.id, 'user_id', v_req.user_id),
      'member_joined', v_member.display_name || ' joined the event'
    );

    insert into public.notifications (user_id, event_id, title, message, type)
    values (v_req.user_id, p_event_id, left('You''re in ' || v_event.name, 200),
            left('You joined as ' || v_member.display_name || '.', 2000), 'join_answered');
    insert into public.notifications (user_id, event_id, title, message, type)
    select distinct em.user_id, p_event_id,
           left(v_member.display_name || ' joined ' || v_event.name, 200),
           left(private.member_name(v_actor) || ' approved their request.', 2000),
           'participant_joined'
    from public.event_members em
    where em.event_id = p_event_id and em.status = 'active' and em.role in ('organizer', 'admin')
      and em.user_id is not null and em.id <> v_actor and em.user_id <> v_req.user_id;

    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'This was already answered or withdrawn' using errcode = 'P0001';
  end if;
  return v_count;
end;
$$;

-- Says no. The person can open the link again and pick another name.
create or replace function public.reject_join_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req   public.join_requests;
  v_actor uuid;
  v_name  text;
begin
  select * into v_req from public.join_requests r where r.id = p_request_id for update;
  v_actor := case when found then private.current_member_id(v_req.event_id) end;
  if (select auth.uid()) is null or v_actor is null or not private.can_manage_event(v_req.event_id) then
    raise exception 'Only the organizer or an admin can answer this' using errcode = '42501';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'This was already answered or withdrawn' using errcode = 'P0001';
  end if;

  update public.join_requests r set status = 'rejected', decided_at = now(), decided_by = v_actor where r.id = v_req.id;

  -- For managers only (audit log), not the activity everybody sees.
  insert into public.audit_logs (event_id, actor_id, action, entity_type, entity_id, old_values, new_values)
  values (v_req.event_id, v_actor, 'join_request.rejected', 'join_request', v_req.id,
          jsonb_build_object('status', 'pending'),
          jsonb_build_object('status', 'rejected', 'member_id', v_req.member_id, 'user_id', v_req.user_id));

  -- No event_id: they can't open the event.
  select e.name into v_name from public.events e where e.id = v_req.event_id;
  insert into public.notifications (user_id, title, message, type)
  values (v_req.user_id, left('Your request to join ' || v_name || ' wasn''t approved', 200),
          left('You asked to join as ' || private.member_name(v_req.member_id)
               || '. If you picked the wrong name, open the link again.', 2000),
          'join_answered');
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges: signed-in users only (each function checks the caller itself).
-- ---------------------------------------------------------------------------

revoke execute on function
  private.joinable_event(uuid, text),
  private.close_join_requests()
from public, anon, authenticated;

revoke execute on function
  public.get_event_join_link(uuid),
  public.create_event_join_link(uuid),
  public.disable_event_join_link(uuid),
  public.get_join_link(text),
  public.request_to_join(text, uuid),
  public.cancel_join_request(uuid),
  public.list_join_requests(uuid),
  public.approve_join_requests(uuid, uuid[]),
  public.reject_join_request(uuid)
from public, anon;

grant execute on function
  public.get_event_join_link(uuid),
  public.create_event_join_link(uuid),
  public.disable_event_join_link(uuid),
  public.get_join_link(text),
  public.request_to_join(text, uuid),
  public.cancel_join_request(uuid),
  public.list_join_requests(uuid),
  public.approve_join_requests(uuid, uuid[]),
  public.reject_join_request(uuid)
to authenticated, service_role;
