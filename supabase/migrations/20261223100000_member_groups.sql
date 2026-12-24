-- =============================================================================
-- Migration 18: reusable members and member groups
--
--  * member_profiles: people a user has saved, to add to groups and events.
--    They don't need an EventSplit account. Only the owner can see them.
--  * member_groups, member_group_members: the owner's groups (Friends, Family…).
--  * event_members.member_profile_id: which saved person a participant came
--    from. Optional; the participant keeps their own copy of the name and
--    contact details, so editing or deleting a saved person or a group never
--    changes an event, its money or its history.
--  * member-images: private bucket for member photos and group covers.
--
--  RPCs (they check the caller themselves; the tables have no direct writes):
--  * create_member_group, update_member_group, delete_member_group
--  * add_group_members, remove_group_members
--  * update_member_profile, delete_member_profile
--  * create_event_with_members: the event, its collection settings and its
--    participants in one transaction.
--  Changed: add_event_members (links saved people, up to 200 at a time) and
--  list_event_members (returns member_profile_id for your own saved people).
--
--  The same person: the same email, or the same phone number (the last 10
--  digits, so "+91 98765 43210" is "9876543210"). A matching name alone is not
--  enough; the app asks.
--
-- No money rules change. Nothing is deleted.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- The last 10 digits: the same number with or without the country code or a leading 0.
create or replace function private.phone_key(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10), '')
$$;

revoke execute on function private.phone_key(text) from public, anon, authenticated;
grant execute on function private.phone_key(text) to service_role;

create table public.member_profiles (
  id             uuid primary key default gen_random_uuid(),
  owner_user_id  uuid not null references public.profiles (id) on delete cascade,
  full_name      text not null check (char_length(btrim(full_name)) between 1 and 80),
  phone          text check (phone is null or phone ~ '^\+?[0-9][0-9 ()-]{5,18}$'),
  email          text check (email is null or (char_length(email) <= 254 and email = lower(email))),
  -- A path in the member-images bucket, always in the owner's own folder.
  avatar_path    text check (avatar_path is null or (
                   char_length(avatar_path) <= 200 and split_part(avatar_path, '/', 1) = owner_user_id::text)),
  notes          text check (notes is null or char_length(notes) <= 500),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- Target for the composite foreign key that keeps a group and its members with one owner.
  constraint member_profiles_id_owner_key unique (id, owner_user_id)
);

comment on table public.member_profiles is
  'People a user has saved to reuse in groups and events. Private to the owner; not an EventSplit account.';

create unique index member_profiles_owner_email on public.member_profiles (owner_user_id, email) where email is not null;
create unique index member_profiles_owner_phone on public.member_profiles (owner_user_id, private.phone_key(phone))
  where phone is not null;
create index member_profiles_owner_name on public.member_profiles (owner_user_id, lower(full_name));

create trigger member_profiles_set_updated_at
  before update on public.member_profiles
  for each row execute function public.set_updated_at();

create table public.member_groups (
  id             uuid primary key default gen_random_uuid(),
  owner_user_id  uuid not null references public.profiles (id) on delete cascade,
  name           text not null check (char_length(btrim(name)) between 1 and 60),
  description    text check (description is null or char_length(description) <= 300),
  icon           text not null default 'users' check (icon ~ '^[a-z0-9-]{1,40}$'), -- a key in the app's icon list
  cover_image    text check (cover_image is null or (
                   char_length(cover_image) <= 200 and split_part(cover_image, '/', 1) = owner_user_id::text)),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint member_groups_id_owner_key unique (id, owner_user_id)
);

comment on table public.member_groups is 'A user''s reusable groups of people (Friends, Family…). Private to the owner.';

create unique index member_groups_owner_name on public.member_groups (owner_user_id, lower(btrim(name)));

create trigger member_groups_set_updated_at
  before update on public.member_groups
  for each row execute function public.set_updated_at();

create table public.member_group_members (
  id                 uuid primary key default gen_random_uuid(),
  owner_user_id      uuid not null,
  group_id           uuid not null,
  member_profile_id  uuid not null,
  created_at         timestamptz not null default now(),
  constraint member_group_members_once unique (group_id, member_profile_id),
  -- Both sides carry the owner, so nobody's person can end up in someone else's group.
  constraint member_group_members_group_fk foreign key (group_id, owner_user_id)
    references public.member_groups (id, owner_user_id) on delete cascade,
  constraint member_group_members_profile_fk foreign key (member_profile_id, owner_user_id)
    references public.member_profiles (id, owner_user_id) on delete cascade
);

create index member_group_members_profile_idx on public.member_group_members (member_profile_id);
create index member_group_members_owner_idx on public.member_group_members (owner_user_id);

-- Which saved person a participant came from. Set null (never cascade) when that person is deleted.
alter table public.event_members
  add column member_profile_id uuid references public.member_profiles (id) on delete set null;

comment on column public.event_members.member_profile_id is
  'The saved person (member_profiles) this participant was added from, if any. Only their owner sees it.';

create index event_members_member_profile_idx on public.event_members (member_profile_id)
  where member_profile_id is not null;
create unique index event_members_one_per_member_profile on public.event_members (event_id, member_profile_id)
  where member_profile_id is not null and status in ('invited', 'active');

-- ---------------------------------------------------------------------------
-- RLS: the owner reads; nobody writes directly (RPCs only).
-- ---------------------------------------------------------------------------

alter table public.member_profiles enable row level security;
alter table public.member_groups enable row level security;
alter table public.member_group_members enable row level security;

create policy "member profiles: owner reads"
  on public.member_profiles for select to authenticated
  using (owner_user_id = (select auth.uid()));

create policy "member groups: owner reads"
  on public.member_groups for select to authenticated
  using (owner_user_id = (select auth.uid()));

create policy "member group members: owner reads"
  on public.member_group_members for select to authenticated
  using (owner_user_id = (select auth.uid()));

revoke all on table public.member_profiles, public.member_groups, public.member_group_members from anon, authenticated;
grant select on table public.member_profiles, public.member_groups, public.member_group_members to authenticated;
grant all on table public.member_profiles, public.member_groups, public.member_group_members to service_role;

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

-- Trims and checks one person sent by the app. Accepts display_name (events) or full_name (saved people).
create or replace function private.clean_person(
  p_item jsonb, out full_name text, out phone text, out email text, out notes text
)
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_item is null or jsonb_typeof(p_item) <> 'object' then
    raise exception 'Each person must be an object' using errcode = 'P0001';
  end if;
  full_name := btrim(coalesce(p_item ->> 'display_name', p_item ->> 'full_name', ''));
  phone := nullif(btrim(coalesce(p_item ->> 'phone', '')), '');
  email := lower(nullif(btrim(coalesce(p_item ->> 'email', '')), ''));
  notes := nullif(btrim(coalesce(p_item ->> 'notes', '')), '');

  if char_length(full_name) not between 1 and 80 then
    raise exception 'Each person needs a name of 1 to 80 characters' using errcode = 'P0001';
  end if;
  if phone is not null and phone !~ '^\+?[0-9][0-9 ()-]{5,18}$' then
    raise exception '% has a phone number that isn''t valid', full_name using errcode = 'P0001';
  end if;
  if email is not null and (char_length(email) > 254 or email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    raise exception '% has an email address that isn''t valid', full_name using errcode = 'P0001';
  end if;
  if notes is not null and char_length(notes) > 500 then
    raise exception 'Notes for % must be 500 characters or fewer', full_name using errcode = 'P0001';
  end if;
end;
$$;

-- The saved person an item points at (its member_profile_id), or null. Refuses anyone else's.
create or replace function private.picked_member_profile(p_owner uuid, p_item jsonb)
returns public.member_profiles
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id  text := nullif(btrim(coalesce(p_item ->> 'member_profile_id', '')), '');
  v_row public.member_profiles;
begin
  if v_id is null then
    return null;
  end if;
  if v_id ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then
    select * into v_row from public.member_profiles mp where mp.id = v_id::uuid and mp.owner_user_id = p_owner;
  end if;
  if v_row.id is null then
    raise exception 'One of these people is no longer in your saved members. Refresh and try again.' using errcode = 'P0001';
  end if;
  return v_row;
end;
$$;

-- Adds details a saved person was missing. Never overwrites one they have, and
-- leaves out an email or phone that another of the owner's people already has.
create or replace function private.fill_member_profile(
  p_profile public.member_profiles, p_phone text, p_email text, p_notes text, p_avatar_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := coalesce(p_profile.phone, p_phone);
  v_email text := coalesce(p_profile.email, p_email);
  v_notes text := coalesce(p_profile.notes, p_notes);
  v_avatar text := coalesce(p_profile.avatar_path, p_avatar_path);
begin
  if p_profile.phone is null and v_phone is not null and exists (
    select 1 from public.member_profiles mp
    where mp.owner_user_id = p_profile.owner_user_id and mp.id <> p_profile.id and mp.phone is not null
      and private.phone_key(mp.phone) = private.phone_key(v_phone)
  ) then
    v_phone := null;
  end if;
  if p_profile.email is null and v_email is not null and exists (
    select 1 from public.member_profiles mp
    where mp.owner_user_id = p_profile.owner_user_id and mp.id <> p_profile.id and mp.email = v_email
  ) then
    v_email := null;
  end if;
  if (v_phone, v_email, v_notes, v_avatar)
     is distinct from (p_profile.phone, p_profile.email, p_profile.notes, p_profile.avatar_path) then
    update public.member_profiles mp
    set phone = v_phone, email = v_email, notes = v_notes, avatar_path = v_avatar
    where mp.id = p_profile.id;
  end if;
end;
$$;

-- Finds the owner's saved person with this email or phone, or (p_save) saves a new one.
-- A match keeps its own details and only gets the ones it was missing. p_strict
-- raises when it can't be settled; otherwise the id is null and nothing is saved.
create or replace function private.resolve_member_profile(
  p_owner uuid, p_name text, p_phone text, p_email text, p_notes text, p_avatar_path text,
  p_save boolean, p_strict boolean, out profile_id uuid, out created boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_by_email public.member_profiles;
  v_by_phone public.member_profiles;
begin
  created := false;
  if p_save then
    -- One change to a user's saved people at a time, so the checks below hold.
    perform 1 from public.profiles p where p.id = p_owner for no key update;
  end if;
  if p_email is not null then
    select * into v_by_email from public.member_profiles mp where mp.owner_user_id = p_owner and mp.email = p_email;
  end if;
  if p_phone is not null then
    select * into v_by_phone from public.member_profiles mp
    where mp.owner_user_id = p_owner and mp.phone is not null
      and private.phone_key(mp.phone) = private.phone_key(p_phone);
  end if;

  if v_by_email.id is not null and v_by_phone.id is not null and v_by_email.id <> v_by_phone.id then
    if p_strict then
      raise exception '%''s email belongs to % and the phone number to %. Check which one is right.',
        p_name, v_by_email.full_name, v_by_phone.full_name using errcode = 'P0001';
    end if;
    return;
  end if;

  profile_id := coalesce(v_by_email.id, v_by_phone.id);
  if profile_id is not null then
    if p_save then
      perform private.fill_member_profile(
        case when v_by_email.id is not null then v_by_email else v_by_phone end, p_phone, p_email, p_notes, p_avatar_path);
    end if;
    return;
  end if;
  if not p_save then
    return;
  end if;

  if (select count(*) from public.member_profiles mp where mp.owner_user_id = p_owner) >= 1000 then
    if p_strict then
      raise exception 'You can save up to 1,000 people. Delete some you no longer need first.' using errcode = 'P0001';
    end if;
    return;
  end if;
  insert into public.member_profiles (owner_user_id, full_name, phone, email, notes, avatar_path)
  values (p_owner, p_name, p_phone, p_email, p_notes, p_avatar_path)
  returning id into profile_id;
  created := true;
end;
$$;

-- The caller's own group, locked for a change.
create or replace function private.own_group(p_group_id uuid)
returns public.member_groups
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group public.member_groups;
begin
  select * into v_group from public.member_groups g
  where g.id = p_group_id and g.owner_user_id = (select auth.uid())
  for update;
  if v_group.id is null then
    raise exception 'That group isn''t yours, or it was deleted' using errcode = '42501';
  end if;
  return v_group;
end;
$$;

-- Adds people to a group: saved ones (member_profile_id) or new ones (full_name, phone,
-- email, notes, avatar_path). All or nothing. Returns one entry per person, in order.
create or replace function private.add_people_to_group(p_group public.member_groups, p_members jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner   uuid := p_group.owner_user_id;
  v_item    jsonb;
  v_saved   public.member_profiles;
  v_person  record;
  v_found   record;
  v_avatar  text;
  v_added   boolean;
  v_result  jsonb := '[]'::jsonb;
begin
  if p_members is null or jsonb_typeof(p_members) <> 'array' or jsonb_array_length(p_members) = 0 then
    raise exception 'Add at least one person' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_members) > 200 then
    raise exception 'Add at most 200 people at a time' using errcode = 'P0001';
  end if;
  perform 1 from public.profiles p where p.id = v_owner for no key update;

  for v_item in select value from jsonb_array_elements(p_members) loop
    v_saved := private.picked_member_profile(v_owner, v_item);
    if v_saved.id is not null then
      v_item := jsonb_build_object('full_name', v_saved.full_name) || (v_item - 'full_name' - 'display_name');
    end if;
    select * into v_person from private.clean_person(v_item);
    v_avatar := nullif(btrim(coalesce(v_item ->> 'avatar_path', '')), '');
    if v_saved.id is null then
      select * into v_found from private.resolve_member_profile(
        v_owner, v_person.full_name, v_person.phone, v_person.email, v_person.notes, v_avatar, true, true);
    else
      perform private.fill_member_profile(v_saved, v_person.phone, v_person.email, v_person.notes, v_avatar);
      select v_saved.id as profile_id, false as created into v_found;
    end if;
    select * into v_saved from public.member_profiles mp where mp.id = v_found.profile_id;

    insert into public.member_group_members (owner_user_id, group_id, member_profile_id)
    values (v_owner, p_group.id, v_saved.id)
    on conflict on constraint member_group_members_once do nothing;
    v_added := found;

    v_result := v_result || jsonb_build_object(
      'member_profile_id', v_saved.id, 'full_name', v_saved.full_name, 'avatar_path', v_saved.avatar_path,
      'added', v_added, 'created', v_found.created);
  end loop;
  return v_result;
end;
$$;

revoke execute on function
  private.clean_person(jsonb),
  private.picked_member_profile(uuid, jsonb),
  private.fill_member_profile(public.member_profiles, text, text, text, text),
  private.resolve_member_profile(uuid, text, text, text, text, text, boolean, boolean),
  private.own_group(uuid),
  private.add_people_to_group(public.member_groups, jsonb)
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------------

create or replace function public.create_member_group(
  p_name text, p_description text default null, p_icon text default 'users', p_cover_image text default null,
  p_members jsonb default null,
  -- Client-generated id: a retried submit returns the group it already created.
  p_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_name    text := btrim(coalesce(p_name, ''));
  v_group   public.member_groups;
  v_members jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'Sign in to create a group' using errcode = '42501';
  end if;
  perform 1 from public.profiles p where p.id = v_uid for no key update;

  if p_request_id is not null then
    select * into v_group from public.member_groups g where g.id = p_request_id;
    if v_group.id is not null then
      if v_group.owner_user_id <> v_uid then
        raise exception 'That group id is already in use' using errcode = 'P0001';
      end if;
      return jsonb_build_object('group', to_jsonb(v_group), 'members', v_members);
    end if;
  end if;

  if char_length(v_name) not between 1 and 60 then
    raise exception 'Enter a group name of 1 to 60 characters' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_description, ''))) > 300 then
    raise exception 'The description must be 300 characters or fewer' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.member_groups g where g.owner_user_id = v_uid and lower(btrim(g.name)) = lower(v_name)) then
    raise exception 'You already have a group called "%"', v_name using errcode = 'P0001';
  end if;
  if (select count(*) from public.member_groups g where g.owner_user_id = v_uid) >= 100 then
    raise exception 'You can have up to 100 groups. Delete one you no longer need first.' using errcode = 'P0001';
  end if;

  insert into public.member_groups (id, owner_user_id, name, description, icon, cover_image)
  values (coalesce(p_request_id, gen_random_uuid()), v_uid, v_name, nullif(btrim(coalesce(p_description, '')), ''),
          coalesce(nullif(btrim(coalesce(p_icon, '')), ''), 'users'), nullif(btrim(coalesce(p_cover_image, '')), ''))
  returning * into v_group;

  if p_members is not null and p_members <> '[]'::jsonb then
    v_members := private.add_people_to_group(v_group, p_members);
  end if;
  return jsonb_build_object('group', to_jsonb(v_group), 'members', v_members);
end;
$$;

create or replace function public.update_member_group(
  p_group_id uuid, p_name text, p_description text, p_icon text, p_cover_image text
)
returns public.member_groups
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group public.member_groups := private.own_group(p_group_id);
  v_name  text := btrim(coalesce(p_name, ''));
begin
  if char_length(v_name) not between 1 and 60 then
    raise exception 'Enter a group name of 1 to 60 characters' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_description, ''))) > 300 then
    raise exception 'The description must be 300 characters or fewer' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.member_groups g
    where g.owner_user_id = v_group.owner_user_id and g.id <> v_group.id and lower(btrim(g.name)) = lower(v_name)
  ) then
    raise exception 'You already have a group called "%"', v_name using errcode = 'P0001';
  end if;

  update public.member_groups g
  set name = v_name,
      description = nullif(btrim(coalesce(p_description, '')), ''),
      icon = coalesce(nullif(btrim(coalesce(p_icon, '')), ''), 'users'),
      cover_image = nullif(btrim(coalesce(p_cover_image, '')), '')
  where g.id = v_group.id
  returning * into v_group;
  return v_group;
end;
$$;

-- Deletes the group and its member list only: the people stay saved, and events are not touched.
create or replace function public.delete_member_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group public.member_groups := private.own_group(p_group_id);
begin
  delete from public.member_groups g where g.id = v_group.id;
end;
$$;

create or replace function public.add_group_members(p_group_id uuid, p_members jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.add_people_to_group(private.own_group(p_group_id), p_members);
end;
$$;

-- Takes people out of a group. They stay saved, and in their other groups and events.
create or replace function public.remove_group_members(p_group_id uuid, p_member_profile_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group public.member_groups := private.own_group(p_group_id);
  v_count integer;
begin
  delete from public.member_group_members m
  where m.group_id = v_group.id and m.member_profile_id = any (coalesce(p_member_profile_ids, '{}'));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Saved people
-- ---------------------------------------------------------------------------

-- Changes the saved details only. Events they are already in keep their own copy.
create or replace function public.update_member_profile(
  p_member_profile_id uuid, p_full_name text, p_phone text, p_email text, p_notes text, p_avatar_path text
)
returns public.member_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_row    public.member_profiles;
  v_person record;
  v_other  text;
begin
  perform 1 from public.profiles p where p.id = v_uid for no key update;
  select * into v_row from public.member_profiles mp
  where mp.id = p_member_profile_id and mp.owner_user_id = v_uid
  for update;
  if v_row.id is null then
    raise exception 'That person isn''t in your saved members' using errcode = '42501';
  end if;
  select * into v_person from private.clean_person(
    jsonb_build_object('full_name', p_full_name, 'phone', p_phone, 'email', p_email, 'notes', p_notes));

  select mp.full_name into v_other from public.member_profiles mp
  where mp.owner_user_id = v_uid and mp.id <> v_row.id and mp.email = v_person.email;
  if v_other is not null then
    raise exception '% already has this email', v_other using errcode = 'P0001';
  end if;
  select mp.full_name into v_other from public.member_profiles mp
  where mp.owner_user_id = v_uid and mp.id <> v_row.id and mp.phone is not null
    and private.phone_key(mp.phone) = private.phone_key(v_person.phone);
  if v_other is not null then
    raise exception '% already has this phone number', v_other using errcode = 'P0001';
  end if;

  update public.member_profiles mp
  set full_name = v_person.full_name, phone = v_person.phone, email = v_person.email, notes = v_person.notes,
      avatar_path = nullif(btrim(coalesce(p_avatar_path, '')), '')
  where mp.id = v_row.id
  returning * into v_row;
  return v_row;
end;
$$;

-- Removes a saved person from every group. Events they are in keep them, with all their history.
create or replace function public.delete_member_profile(p_member_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.member_profiles mp
  where mp.id = p_member_profile_id and mp.owner_user_id = (select auth.uid());
  if not found then
    raise exception 'That person isn''t in your saved members' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- add_event_members: as in migration 17, and each person may also carry
--  * member_profile_id: one of the caller's saved people. The saved phone and
--    email win over the ones sent; display_name may differ (to tell two Aruns apart).
--  * save: true to keep a new person (or a saved one's missing phone or email)
--    in the caller's saved members.
-- Private notes on a saved person are never copied into an event.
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

    insert into public.event_members (event_id, user_id, display_name, phone, email, notes, role, status, member_profile_id)
    values (p_event_id, null, v_person.full_name, v_person.phone, v_person.email, v_person.notes, v_role, 'invited', v_profile_id)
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
-- create_event_with_members: create_event_with_collection, then the people, in
-- one transaction. Nothing but names and contact details comes along: the new
-- event starts with its own participants and no money.
-- ---------------------------------------------------------------------------

create or replace function public.create_event_with_members(
  p_name                     text,
  p_start_date               date,
  p_members                  jsonb,
  p_collection               jsonb default null,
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
  -- A retried submit finds the event with its people already in it.
  v_existed boolean := p_request_id is not null
                       and exists (select 1 from public.events e where e.id = p_request_id);
begin
  v_event := public.create_event_with_collection(
    p_name => p_name, p_start_date => p_start_date, p_collection => p_collection, p_event_type => p_event_type,
    p_description => p_description, p_location => p_location, p_end_date => p_end_date, p_currency => p_currency,
    p_budget => p_budget, p_require_expense_approval => p_require_expense_approval, p_status => p_status,
    p_request_id => p_request_id);

  if not v_existed and p_members is not null and p_members <> '[]'::jsonb then
    perform 1 from public.add_event_members(v_event.id, p_members);
  end if;
  return v_event;
end;
$$;

-- ---------------------------------------------------------------------------
-- list_event_members: as in migration 17, plus member_profile_id for the
-- caller's own saved people. The return type changes, so drop and create.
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
  member_profile_id     uuid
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
    mp.id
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
-- Privileges: signed-in users only (each function checks the caller itself).
-- ---------------------------------------------------------------------------

revoke execute on function
  public.create_member_group(text, text, text, text, jsonb, uuid),
  public.update_member_group(uuid, text, text, text, text),
  public.delete_member_group(uuid),
  public.add_group_members(uuid, jsonb),
  public.remove_group_members(uuid, uuid[]),
  public.update_member_profile(uuid, text, text, text, text, text),
  public.delete_member_profile(uuid),
  public.create_event_with_members(text, date, jsonb, jsonb, text, text, text, date, text, numeric, boolean, text, uuid),
  public.list_event_members(uuid)
from public, anon;

grant execute on function
  public.create_member_group(text, text, text, text, jsonb, uuid),
  public.update_member_group(uuid, text, text, text, text),
  public.delete_member_group(uuid),
  public.add_group_members(uuid, jsonb),
  public.remove_group_members(uuid, uuid[]),
  public.update_member_profile(uuid, text, text, text, text, text),
  public.delete_member_profile(uuid),
  public.create_event_with_members(text, date, jsonb, jsonb, text, text, text, date, text, numeric, boolean, text, uuid),
  public.list_event_members(uuid)
to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- member-images: private bucket for member photos and group covers.
-- Objects live at {owner's user id}/{uuid}.{ext}; only the owner reads them.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('member-images', 'member-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "member images: owner reads"
  on storage.objects for select to authenticated
  using (bucket_id = 'member-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "member images: owner uploads"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'member-images'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "member images: owner removes"
  on storage.objects for delete to authenticated
  using (bucket_id = 'member-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
