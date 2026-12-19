-- EventSplit migration 1/6: shared utilities.
--
-- gen_random_uuid() is built into Postgres 13+, so no extension is needed.

-- Keeps updated_at current on every UPDATE (profiles, events, expenses, user_devices).
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function public.set_updated_at() is 'Trigger: sets updated_at = now() on update.';

-- Trigger functions never need to be called directly by API roles.
revoke execute on function public.set_updated_at() from public, anon, authenticated;
