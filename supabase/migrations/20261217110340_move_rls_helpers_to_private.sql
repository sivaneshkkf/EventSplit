-- EventSplit migration 7: move the RLS helper functions out of the API.
--
-- Supabase's security advisor (lint 0029,
-- authenticated_security_definer_function_executable) flagged the six helpers
-- from migration 4 because, in the exposed `public` schema, any signed-in user
-- could call them at /rest/v1/rpc/<name>. Policies need `authenticated` to have
-- EXECUTE on them, so the fix is to move them to a schema PostgREST doesn't
-- expose. `private` is not in the API's exposed schemas, and must never be
-- added to them.
--
-- Policies store a reference to the function itself, not its name, so moving
-- the functions keeps every existing table and storage policy working
-- unchanged. Four helpers call other helpers by schema-qualified name, so those
-- bodies are re-created below with the new names. Grants and comments move
-- with the functions.
--
-- From now on, policies and RPCs call private.current_member_id(...),
-- private.has_event_role(...), private.is_event_member(...),
-- private.is_event_organizer(...), private.can_manage_event(...) and
-- private.can_view_event(...).

create schema if not exists private;

comment on schema private is
  'Internal helpers for RLS policies and RPCs. Not exposed through the Data API.';

-- Nobody but the owner gets anything in this schema by default.
revoke all on schema private from public;
revoke all on schema private from anon;
-- Policies run as the caller, so the caller needs to resolve these helpers.
grant usage on schema private to authenticated, service_role;

-- Functions created here later must not become callable by everyone.
alter default privileges in schema private revoke execute on functions from public;
alter default privileges in schema private revoke execute on functions from anon;

alter function public.current_member_id(uuid) set schema private;
alter function public.has_event_role(uuid, text[]) set schema private;
alter function public.is_event_member(uuid) set schema private;
alter function public.is_event_organizer(uuid) set schema private;
alter function public.can_manage_event(uuid) set schema private;
alter function public.can_view_event(uuid) set schema private;

-- Re-point the bodies that call another helper. `create or replace` keeps each
-- function's identity, so its grants and the policies that use it are kept.
create or replace function private.is_event_member(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_event_role(p_event_id, array['organizer', 'admin', 'participant'])
$$;

create or replace function private.is_event_organizer(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_event_role(p_event_id, array['organizer'])
$$;

create or replace function private.can_manage_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_event_role(p_event_id, array['organizer', 'admin'])
$$;

create or replace function private.can_view_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_event_member(p_event_id)
$$;

-- Restate the grants, so this migration alone shows who can execute what.
revoke execute on function
  private.current_member_id(uuid),
  private.has_event_role(uuid, text[]),
  private.is_event_member(uuid),
  private.is_event_organizer(uuid),
  private.can_manage_event(uuid),
  private.can_view_event(uuid)
from public, anon;

grant execute on function
  private.current_member_id(uuid),
  private.has_event_role(uuid, text[]),
  private.is_event_member(uuid),
  private.is_event_organizer(uuid),
  private.can_manage_event(uuid),
  private.can_view_event(uuid)
to authenticated, service_role;
