-- EventSplit migration 5/6: Row Level Security on every table (spec §12).
--
-- Model: the browser READS through RLS; it WRITES only where a policy below
-- says so. Everything else (creating events, members, invitations, expenses,
-- approvals, settlements, audit rows) goes through security-definer RPCs in
-- later phases, which check membership and role themselves and write the
-- audit log in the same transaction.
--
-- No table has a `using (true)` policy or a policy that admits any signed-in
-- user. anon gets nothing. Table privileges are granted explicitly, so the
-- result does not depend on the project's default privileges.

-- ---------------------------------------------------------------------------
-- Baseline privileges: no anon access, no direct writes, read via RLS.
-- ---------------------------------------------------------------------------

revoke all on table
  public.events, public.event_members, public.invitations, public.expense_categories,
  public.expenses, public.expense_payments, public.expense_splits, public.settlements,
  public.settlement_allocations, public.attachments, public.expense_approvals,
  public.notifications, public.audit_logs, public.event_activity, public.user_devices,
  public.expense_revisions
from anon, authenticated;

grant select on table
  public.events, public.event_members, public.expense_categories,
  public.expenses, public.expense_payments, public.expense_splits, public.settlements,
  public.settlement_allocations, public.attachments, public.expense_approvals,
  public.notifications, public.audit_logs, public.event_activity, public.user_devices,
  public.expense_revisions
to authenticated;

grant all on table
  public.events, public.event_members, public.invitations, public.expense_categories,
  public.expenses, public.expense_payments, public.expense_splits, public.settlements,
  public.settlement_allocations, public.attachments, public.expense_approvals,
  public.notifications, public.audit_logs, public.event_activity, public.user_devices,
  public.expense_revisions
to service_role;

alter table public.events enable row level security;
alter table public.event_members enable row level security;
alter table public.invitations enable row level security;
alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_payments enable row level security;
alter table public.expense_splits enable row level security;
alter table public.settlements enable row level security;
alter table public.settlement_allocations enable row level security;
alter table public.attachments enable row level security;
alter table public.expense_approvals enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.event_activity enable row level security;
alter table public.user_devices enable row level security;
alter table public.expense_revisions enable row level security;

-- ---------------------------------------------------------------------------
-- events: members read; the organizer updates the editable columns.
-- Insert (with the organizer membership) and delete are RPC-only.
-- ---------------------------------------------------------------------------

create policy "events: members read"
  on public.events for select to authenticated
  using (public.is_event_member(id));

create policy "events: organizer updates"
  on public.events for update to authenticated
  using (public.is_event_organizer(id))
  with check (public.is_event_organizer(id));

grant update (
  name, description, event_type, location, start_date, end_date, currency, budget,
  cover_image, status, require_expense_approval
) on table public.events to authenticated;

-- ---------------------------------------------------------------------------
-- event_members: members of the event read the roster. All writes are RPCs
-- (add/remove member, change role, accept invitation) that enforce: only the
-- organizer changes roles, nobody promotes themselves, admins can't touch the
-- organizer, exactly one active organizer remains.
-- ---------------------------------------------------------------------------

create policy "event_members: members read"
  on public.event_members for select to authenticated
  using (public.is_event_member(event_id));

-- ---------------------------------------------------------------------------
-- invitations: organizer and admins read; token_hash is not selectable.
-- ---------------------------------------------------------------------------

create policy "invitations: managers read"
  on public.invitations for select to authenticated
  using (public.can_manage_event(event_id));

grant select (id, event_id, member_id, invited_by, role, expires_at, accepted_at, status, created_at)
  on table public.invitations to authenticated;

-- ---------------------------------------------------------------------------
-- expense_categories: defaults are visible to every signed-in user; a custom
-- category is visible to its creator and to members of any event with an
-- expense in it. Users manage only their own custom categories.
-- ---------------------------------------------------------------------------

create policy "expense_categories: read defaults, own and in-use"
  on public.expense_categories for select to authenticated
  using (
    is_default
    or created_by = (select auth.uid())
    or exists (
      select 1
      from public.expenses e
      where e.category_id = expense_categories.id
        and public.is_event_member(e.event_id)
    )
  );

create policy "expense_categories: create own custom"
  on public.expense_categories for insert to authenticated
  with check (not is_default and created_by = (select auth.uid()));

create policy "expense_categories: update own custom"
  on public.expense_categories for update to authenticated
  using (not is_default and created_by = (select auth.uid()))
  with check (not is_default and created_by = (select auth.uid()));

create policy "expense_categories: delete own custom"
  on public.expense_categories for delete to authenticated
  using (not is_default and created_by = (select auth.uid()));

grant insert (name, icon, created_by) on table public.expense_categories to authenticated;
grant update (name, icon) on table public.expense_categories to authenticated;
grant delete on table public.expense_categories to authenticated;

-- ---------------------------------------------------------------------------
-- Expenses and their child rows: members of the event read. Writes are RPCs
-- (create/update/approve/reject/void), which also stop anyone approving
-- their own expense.
-- ---------------------------------------------------------------------------

create policy "expenses: members read"
  on public.expenses for select to authenticated
  using (public.is_event_member(event_id));

create policy "expense_payments: members read"
  on public.expense_payments for select to authenticated
  using (exists (
    select 1 from public.expenses e
    where e.id = expense_payments.expense_id
      and public.is_event_member(e.event_id)
  ));

create policy "expense_splits: members read"
  on public.expense_splits for select to authenticated
  using (exists (
    select 1 from public.expenses e
    where e.id = expense_splits.expense_id
      and public.is_event_member(e.event_id)
  ));

create policy "expense_approvals: members read"
  on public.expense_approvals for select to authenticated
  using (exists (
    select 1 from public.expenses e
    where e.id = expense_approvals.expense_id
      and public.is_event_member(e.event_id)
  ));

create policy "expense_revisions: members read"
  on public.expense_revisions for select to authenticated
  using (exists (
    select 1 from public.expenses e
    where e.id = expense_revisions.expense_id
      and public.is_event_member(e.event_id)
  ));

create policy "attachments: members read"
  on public.attachments for select to authenticated
  using (public.is_event_member(event_id));

-- ---------------------------------------------------------------------------
-- Settlements: members read. record/confirm/reject are RPCs: the payer (or an
-- organizer/admin) records; only the member receiving the money confirms.
-- ---------------------------------------------------------------------------

create policy "settlements: members read"
  on public.settlements for select to authenticated
  using (public.is_event_member(event_id));

create policy "settlement_allocations: members read"
  on public.settlement_allocations for select to authenticated
  using (exists (
    select 1 from public.settlements s
    where s.id = settlement_allocations.settlement_id
      and public.is_event_member(s.event_id)
  ));

-- ---------------------------------------------------------------------------
-- notifications: own rows; the user may only flip is_read.
-- ---------------------------------------------------------------------------

create policy "notifications: read own"
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy "notifications: mark own read"
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant update (is_read) on table public.notifications to authenticated;

-- ---------------------------------------------------------------------------
-- Audit trail and activity: written by RPCs only, never updated or deleted.
-- Audit logs are for the organizer and admins; the activity feed is for all
-- members.
-- ---------------------------------------------------------------------------

create policy "audit_logs: managers read"
  on public.audit_logs for select to authenticated
  using (public.can_manage_event(event_id));

create policy "event_activity: members read"
  on public.event_activity for select to authenticated
  using (public.is_event_member(event_id));

-- ---------------------------------------------------------------------------
-- user_devices: a user manages their own devices.
-- ---------------------------------------------------------------------------

create policy "user_devices: read own"
  on public.user_devices for select to authenticated
  using (user_id = (select auth.uid()));

create policy "user_devices: add own"
  on public.user_devices for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "user_devices: update own"
  on public.user_devices for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "user_devices: delete own"
  on public.user_devices for delete to authenticated
  using (user_id = (select auth.uid()));

grant insert (user_id, device_name, push_subscription) on table public.user_devices to authenticated;
grant update (device_name, push_subscription) on table public.user_devices to authenticated;
grant delete on table public.user_devices to authenticated;
