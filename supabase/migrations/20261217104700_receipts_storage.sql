-- EventSplit migration 6/6: the private receipts bucket (spec §6.7).
--
-- Objects live at {event_id}/{expense_id}/{uuid}.{ext}. The bucket is
-- private: receipts are shown with short-lived signed URLs, never public
-- URLs. Decided limit: 5 MB; JPEG, PNG and PDF only.
--
-- A malformed first path segment makes the ::uuid cast fail, which denies
-- access. Uploads must sit exactly two folders deep. Phase 5 records every
-- upload in public.attachments through an RPC and may tighten the upload
-- rule to "the expense's submitter, organizer or admin".

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'expense-receipts',
  'expense-receipts',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "receipts: members read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'expense-receipts'
    and public.is_event_member(((storage.foldername(name))[1])::uuid)
  );

create policy "receipts: members upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'expense-receipts'
    and array_length(storage.foldername(name), 1) = 2
    and public.is_event_member(((storage.foldername(name))[1])::uuid)
  );
