-- =============================================================================
-- Phase 9: user preferences and the rest of the in-app notifications (spec §17, §18 #43–45)
--
--  1. profiles.default_currency: the currency new events start with (Currency Preferences).
--  2. profiles.notification_preferences: { "<type>": false } turns an in-app
--     notification type off; a missing key means on (Notification Preferences).
--     A BEFORE INSERT trigger on notifications drops a row the recipient turned
--     off, so every function that notifies respects it without being rewritten.
--  3. event_completed: everyone in the event (except whoever completed it) is
--     told when an event becomes completed.
--  4. participant_joined: the event's participants are told when someone joins
--     through an invitation link. The organizer and whoever sent the link
--     already get "invitation_accepted" from accept_invitation.
--
-- No new tables and no new policies: users still read and mark only their own
-- notifications, and may update only these two new profile columns.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1–2. Preferences on the profile
-- ---------------------------------------------------------------------------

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
            'event_invitation', 'invitation_accepted', 'participant_joined', 'expense_submitted',
            'expense_approved', 'expense_rejected', 'expense_updated', 'settlement_requested',
            'settlement_confirmed', 'settlement_rejected', 'event_completed')
     );
$$;

alter table public.profiles
  add column default_currency text not null default 'INR'
    constraint profiles_default_currency_format check (default_currency ~ '^[A-Z]{3}$'),
  add column notification_preferences jsonb not null default '{}'::jsonb
    constraint profiles_notification_preferences_valid
      check (private.valid_notification_preferences(notification_preferences));

comment on column public.profiles.default_currency is 'Currency new events start with (ISO 4217).';
comment on column public.profiles.notification_preferences is
  'In-app notification types the user turned off, as { "<type>": false }. Missing means on.';

-- The user may now also change these two columns on their own row ("profiles: update own").
grant update (default_currency, notification_preferences) on table public.profiles to authenticated;

-- Drops a notification its recipient turned off. Security definer: it reads the
-- recipient's profile, which the notifying user can't see under RLS.
create or replace function private.notifications_respect_preferences()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.profiles p
    where p.id = new.user_id and (p.notification_preferences ->> new.type) = 'false'
  ) then
    return null;
  end if;
  return new;
end;
$$;

create trigger notifications_respect_preferences
  before insert on public.notifications
  for each row execute function private.notifications_respect_preferences();

-- ---------------------------------------------------------------------------
-- 3. Event completed
-- ---------------------------------------------------------------------------

create or replace function private.event_completed_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_members(
    new.id,
    array['organizer', 'admin', 'participant'],
    private.current_member_id(new.id),
    left(new.name || ' is completed', 200),
    'The event is closed. Balances and reports stay available; nothing new can be added.',
    'event_completed'
  );
  return null;
end;
$$;

create trigger events_completed_notify
  after update of status on public.events
  for each row
  when (new.status = 'completed' and old.status is distinct from 'completed')
  execute function private.event_completed_notify();

-- ---------------------------------------------------------------------------
-- 4. Participant joined
-- ---------------------------------------------------------------------------

create or replace function private.participant_joined_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_name text;
begin
  select e.name into v_event_name from public.events e where e.id = new.event_id;
  perform private.notify_members(
    new.event_id,
    array['participant'],
    new.id,
    left(new.display_name || ' joined ' || v_event_name, 200),
    'They can now see the event and add expenses.',
    'participant_joined'
  );
  return null;
end;
$$;

create trigger event_members_joined_notify
  after update of status, user_id on public.event_members
  for each row
  when (new.status = 'active' and old.status = 'invited' and new.user_id is not null)
  execute function private.participant_joined_notify();

-- Trigger functions are not called directly.
revoke all on function private.valid_notification_preferences(jsonb) from public, anon;
revoke all on function private.notifications_respect_preferences() from public, anon, authenticated;
revoke all on function private.event_completed_notify() from public, anon, authenticated;
revoke all on function private.participant_joined_notify() from public, anon, authenticated;
grant execute on function private.valid_notification_preferences(jsonb) to authenticated, service_role;
