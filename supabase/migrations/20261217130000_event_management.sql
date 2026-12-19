-- EventSplit migration 8: event management (Phase 3, spec §5.3, §13, §20).
--
-- Adds:
--  * create_event(...)        RPC: the event, the caller's organizer membership,
--                             an audit log row and an activity row, atomically.
--  * delete_event(id, name)   RPC: organizer-only permanent delete (spec §4.1).
--  * list_my_events()         the caller's events with their role and member count.
--  * get_event_summary(id)    totals for the event header and overview cards.
--  * events_audit_update      trigger: every UPDATE of an event (details, status,
--                             settings) writes audit_logs and event_activity.
--  * event-covers bucket      private, 5 MB, JPEG/PNG/WebP; members read, the
--                             organizer uploads and removes.
--
-- Editing an event stays a direct UPDATE on public.events: migration 5 already
-- limits it to the organizer (RLS) and to the editable columns (column grant).
-- The trigger below audits it, whatever path the update comes from.
--
-- create_event and delete_event are security definer and callable by
-- `authenticated` on purpose: they are the API. Supabase's advisor lint 0029
-- lists such functions; for these two that is expected. The read functions are
-- security invoker, so RLS applies to them as it does to a plain select.

-- ---------------------------------------------------------------------------
-- create_event
-- ---------------------------------------------------------------------------

create or replace function public.create_event(
  p_name                     text,
  p_start_date               date,
  p_event_type               text default 'other',
  p_description              text default null,
  p_location                 text default null,
  p_end_date                 date default null,
  p_currency                 text default 'INR',
  p_budget                   numeric default null,
  p_require_expense_approval boolean default true,
  p_status                   text default 'draft',
  -- Client-generated id. A retried submit with the same id returns the event
  -- it already created instead of creating a second one (spec §22).
  p_request_id               uuid default null
)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_profile public.profiles;
  v_event   public.events;
  v_member  uuid;
  v_name    text;
begin
  if v_uid is null then
    raise exception 'Sign in to create an event' using errcode = '42501';
  end if;

  if p_request_id is not null then
    select * into v_event from public.events e where e.id = p_request_id;
    if found then
      if v_event.created_by is distinct from v_uid then
        raise exception 'That event id is already in use' using errcode = 'P0001';
      end if;
      return v_event;
    end if;
  end if;

  -- A new event may start as a draft or with a status that matches its dates.
  -- Cancelling and archiving happen later, from the event's settings.
  if p_status is null or p_status not in ('draft', 'upcoming', 'active', 'completed') then
    raise exception 'A new event must be draft, upcoming, active or completed' using errcode = 'P0001';
  end if;

  if p_budget is not null and p_budget <> round(p_budget, 2) then
    raise exception 'The budget can have at most 2 decimal places' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles p where p.id = v_uid;
  if not found then
    raise exception 'Your profile is missing. See "Backfill profiles" in the README' using errcode = 'P0001';
  end if;

  v_name := left(coalesce(
    nullif(btrim(v_profile.full_name), ''),
    nullif(split_part(coalesce(v_profile.email, ''), '@', 1), ''),
    'Organizer'
  ), 80);

  insert into public.events (
    id, name, description, event_type, location, start_date, end_date, currency, budget,
    status, require_expense_approval, created_by
  )
  values (
    coalesce(p_request_id, gen_random_uuid()),
    btrim(p_name),
    nullif(btrim(p_description), ''),
    coalesce(p_event_type, 'other'),
    nullif(btrim(p_location), ''),
    p_start_date,
    p_end_date,
    upper(coalesce(nullif(btrim(p_currency), ''), 'INR')),
    p_budget,
    p_status,
    coalesce(p_require_expense_approval, true),
    v_uid
  )
  returning * into v_event;

  insert into public.event_members (event_id, user_id, display_name, email, phone, role, status, joined_at)
  values (v_event.id, v_uid, v_name, v_profile.email, v_profile.phone, 'organizer', 'active', now())
  returning id into v_member;

  insert into public.audit_logs (event_id, actor_id, action, entity_type, entity_id, new_values)
  values (v_event.id, v_member, 'event.created', 'event', v_event.id, to_jsonb(v_event));

  insert into public.event_activity (event_id, actor_id, activity_type, description, metadata)
  values (
    v_event.id, v_member, 'event_created',
    left(v_name || ' created the event', 500),
    jsonb_build_object('status', v_event.status)
  );

  return v_event;
end;
$$;

comment on function public.create_event(text, date, text, text, text, date, text, numeric, boolean, text, uuid) is
  'Creates an event with the caller as its organizer, plus audit and activity rows, in one transaction.';

-- ---------------------------------------------------------------------------
-- delete_event: organizer only, and the caller must repeat the event's name.
-- Everything event-scoped cascades. Storage objects (cover, receipts) can't be
-- removed from SQL; the app removes them through the Storage API first.
-- ---------------------------------------------------------------------------

create or replace function public.delete_event(p_event_id uuid, p_confirm_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if (select auth.uid()) is null or not private.is_event_organizer(p_event_id) then
    raise exception 'Only the organizer can delete this event' using errcode = '42501';
  end if;

  select e.name into v_name from public.events e where e.id = p_event_id for update;
  if btrim(coalesce(p_confirm_name, '')) <> btrim(v_name) then
    raise exception 'Type the event name exactly to confirm' using errcode = 'P0001';
  end if;

  -- Payments, splits, approvals, revisions and settlements point at
  -- event_members without a cascade (members are never deleted on their own),
  -- so remove the rows that reference members first, then the event, which
  -- cascades to the members and everything else.
  delete from public.settlements s where s.event_id = p_event_id;
  delete from public.expenses x where x.event_id = p_event_id;
  delete from public.invitations i where i.event_id = p_event_id;
  delete from public.audit_logs a where a.event_id = p_event_id;
  delete from public.event_activity a where a.event_id = p_event_id;
  delete from public.events e where e.id = p_event_id;
end;
$$;

comment on function public.delete_event(uuid, text) is
  'Permanently deletes an event and all its data. Organizer only; p_confirm_name must equal the event name.';

-- ---------------------------------------------------------------------------
-- Audit every event update (details, status, settings), whoever makes it.
-- ---------------------------------------------------------------------------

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

create trigger events_audit_update
  after update on public.events
  for each row execute function public.events_audit_update();

-- ---------------------------------------------------------------------------
-- Read helpers (security invoker: RLS decides what the caller sees).
-- ---------------------------------------------------------------------------

create or replace function public.list_my_events()
returns table (
  id                       uuid,
  name                     text,
  description              text,
  event_type               text,
  location                 text,
  start_date               date,
  end_date                 date,
  currency                 text,
  budget                   numeric,
  cover_image              text,
  status                   text,
  require_expense_approval boolean,
  created_at               timestamptz,
  updated_at               timestamptz,
  my_role                  text,
  my_member_id             uuid,
  member_count             integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    e.id, e.name, e.description, e.event_type, e.location, e.start_date, e.end_date, e.currency,
    e.budget, e.cover_image, e.status, e.require_expense_approval, e.created_at, e.updated_at,
    me.role, me.id,
    (
      select count(*)::integer
      from public.event_members m
      where m.event_id = e.id and m.status in ('invited', 'active')
    )
  from public.events e
  join public.event_members me
    on me.event_id = e.id
   and me.user_id = (select auth.uid())
   and me.status = 'active'
  order by e.start_date desc, e.created_at desc
$$;

comment on function public.list_my_events() is
  'The caller''s events (active memberships), with their role and the number of invited/active members.';

create or replace function public.get_event_summary(p_event_id uuid)
returns table (
  member_count             integer,
  approved_expense_total   numeric,
  approved_expense_count   integer,
  pending_expense_count    integer,
  pending_settlement_count integer,
  expense_count            integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    (select count(*)::integer from public.event_members m
      where m.event_id = p_event_id and m.status in ('invited', 'active')),
    (select coalesce(sum(x.amount), 0) from public.expenses x
      where x.event_id = p_event_id and x.status = 'approved'),
    (select count(*)::integer from public.expenses x
      where x.event_id = p_event_id and x.status = 'approved'),
    (select count(*)::integer from public.expenses x
      where x.event_id = p_event_id and x.status = 'pending'),
    (select count(*)::integer from public.settlements s
      where s.event_id = p_event_id and s.status = 'pending'),
    (select count(*)::integer from public.expenses x
      where x.event_id = p_event_id)
$$;

comment on function public.get_event_summary(uuid) is
  'Header and overview totals for one event. Runs under RLS, so non-members get zeros.';

-- ---------------------------------------------------------------------------
-- Function privileges: signed-in users only. Trigger functions: nobody.
-- ---------------------------------------------------------------------------

revoke execute on function
  public.create_event(text, date, text, text, text, date, text, numeric, boolean, text, uuid),
  public.delete_event(uuid, text),
  public.list_my_events(),
  public.get_event_summary(uuid)
from public, anon;

grant execute on function
  public.create_event(text, date, text, text, text, date, text, numeric, boolean, text, uuid),
  public.delete_event(uuid, text),
  public.list_my_events(),
  public.get_event_summary(uuid)
to authenticated, service_role;

revoke execute on function public.events_audit_update() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- event-covers: private bucket for the optional event image (spec §5.3).
-- Objects live at {event_id}/{uuid}.{ext} and are shown with signed URLs.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-covers', 'event-covers', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "event covers: members read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'event-covers'
    and private.is_event_member(((storage.foldername(name))[1])::uuid)
  );

create policy "event covers: organizer uploads"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'event-covers'
    and array_length(storage.foldername(name), 1) = 1
    and private.is_event_organizer(((storage.foldername(name))[1])::uuid)
  );

create policy "event covers: organizer removes"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'event-covers'
    and private.is_event_organizer(((storage.foldername(name))[1])::uuid)
  );
