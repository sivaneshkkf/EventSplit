-- EventSplit migration 4/6: RLS helper functions (spec §12).
--
-- Every helper is:
--  * security definer, so it reads event_members without re-entering that
--    table's own RLS (which would cause "infinite recursion detected in
--    policy");
--  * set search_path = '' with schema-qualified names (no search_path hijack);
--  * stable, calling (select auth.uid()) so Postgres evaluates it once per query;
--  * executable by authenticated only.
-- Security-definer RPCs in later phases bypass RLS, so each must call these
-- helpers itself before doing anything.

create or replace function public.current_member_id(p_event_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select em.id
  from public.event_members em
  where em.event_id = p_event_id
    and em.user_id = (select auth.uid())
    and em.status = 'active'
  limit 1
$$;

create or replace function public.has_event_role(p_event_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.event_members em
    where em.event_id = p_event_id
      and em.user_id = (select auth.uid())
      and em.status = 'active'
      and em.role = any (p_roles)
  )
$$;

create or replace function public.is_event_member(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_event_role(p_event_id, array['organizer', 'admin', 'participant'])
$$;

create or replace function public.is_event_organizer(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_event_role(p_event_id, array['organizer'])
$$;

create or replace function public.can_manage_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_event_role(p_event_id, array['organizer', 'admin'])
$$;

-- Spec §12 names can_view_event; for now viewing an event means being an
-- active member of it.
create or replace function public.can_view_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_event_member(p_event_id)
$$;

comment on function public.current_member_id(uuid) is 'The caller''s active event_members.id in the event, or null.';
comment on function public.has_event_role(uuid, text[]) is 'True if the caller is an active member of the event with one of the roles.';

revoke execute on function
  public.current_member_id(uuid),
  public.has_event_role(uuid, text[]),
  public.is_event_member(uuid),
  public.is_event_organizer(uuid),
  public.can_manage_event(uuid),
  public.can_view_event(uuid)
from public, anon;

grant execute on function
  public.current_member_id(uuid),
  public.has_event_role(uuid, text[]),
  public.is_event_member(uuid),
  public.is_event_organizer(uuid),
  public.can_manage_event(uuid),
  public.can_view_event(uuid)
to authenticated, service_role;
