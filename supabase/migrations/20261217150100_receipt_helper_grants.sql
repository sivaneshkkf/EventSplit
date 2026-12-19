-- EventSplit migration 11: tidy up one grant from migration 10.
--
-- private.can_edit_receipts is used by the expense-receipts storage policies,
-- so `authenticated` needs EXECUTE on it. On the hosted project it also came
-- out executable by `anon` and PUBLIC (platform default privileges). `anon`
-- has no USAGE on the private schema, so it could never call it; this just
-- makes the grants match the other private helpers.

revoke execute on function private.can_edit_receipts(uuid) from public, anon;
grant execute on function private.can_edit_receipts(uuid) to authenticated, service_role;
