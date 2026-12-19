-- EventSplit Phase 6: balances and settlements (spec §8, §9).
--
--   get_event_balances      per member: paid, share, sent, received, pending, net
--   record_settlement       "I paid Siva ₹2,000" (pending until Siva confirms)
--   confirm_settlement      only the member receiving the money (see below)
--   reject_settlement       same reviewer, with a reason
--   cancel_settlement       the recorder, the payer, or the organizer/admin
--   attach_settlement_proof optional proof image or PDF, while pending
--
-- Money rules (money-engine skill):
--   * net = paid − share + settlements sent − settlements received, counting
--     approved expenses and confirmed settlements only. Positive: should
--     receive. Negative: owes. The nets of an event always add up to zero.
--   * A payment can't be more than the payer owes or the receiver is owed
--     (checked when recording and again when confirming, against the current
--     confirmed state). Paying yourself is refused.
--   * Recording and confirming take a per-event advisory lock, so two
--     confirmations can't both pass the overpayment check at the same time.
--   * Every record carries a client-generated idempotency key; a retried
--     submit returns the first row.
--   * Wording never says money moved: "marked as paid", "confirmed received".
--
-- Who reviews: the member receiving the money. When that member has no
-- account in the event (added by name and not joined yet, or gone), the
-- organizer or an admin reviews for them; otherwise those payments could
-- never be confirmed. The settlements_reviewed_by_recipient constraint is
-- replaced by that rule in the RPCs, and confirmed_by records who reviewed.
-- When the receiver records the payment themselves ("Bala paid me in cash"),
-- it is confirmed at once: they are the one who would confirm it.

-- ---------------------------------------------------------------------------
-- Schema changes
-- ---------------------------------------------------------------------------

alter table public.settlements drop constraint if exists settlements_reviewed_by_recipient;

alter table public.settlements
  add column if not exists review_note text check (review_note is null or char_length(review_note) <= 1000),
  add column if not exists proof_path text;

alter table public.settlements
  add constraint settlements_proof_path_format check (
    proof_path is null
    or proof_path ~ ('^' || event_id::text || '/' || id::text || '/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$'));

comment on column public.settlements.confirmed_by is
  'The member who confirmed or rejected it: the receiver, or the organizer/admin when the receiver has no account.';
comment on column public.settlements.confirmed_at is 'When it was confirmed or rejected.';
comment on column public.settlements.review_note is 'Why it was rejected or cancelled.';

-- Private bucket for payment proofs: {event_id}/{settlement_id}/{uuid}.{ext}.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('settlement-proofs', 'settlement-proofs', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- Balances
-- ---------------------------------------------------------------------------

create or replace function private.event_balances(p_event_id uuid)
returns table (
  member_id uuid, paid numeric, share numeric, sent numeric, received numeric,
  pending_out numeric, pending_in numeric, net numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with members as (
    select em.id from public.event_members em where em.event_id = p_event_id
  ),
  paid as (
    select p.member_id, sum(p.amount) as amount
    from public.expense_payments p
    join public.expenses e on e.id = p.expense_id
    where e.event_id = p_event_id and e.status = 'approved'
    group by p.member_id
  ),
  shared as (
    select s.member_id, sum(s.share_amount) as amount
    from public.expense_splits s
    join public.expenses e on e.id = s.expense_id
    where e.event_id = p_event_id and e.status = 'approved'
    group by s.member_id
  ),
  sent as (
    select st.from_member_id as member_id,
           sum(st.amount) filter (where st.status = 'confirmed') as confirmed,
           sum(st.amount) filter (where st.status = 'pending') as pending
    from public.settlements st
    where st.event_id = p_event_id
    group by st.from_member_id
  ),
  received as (
    select st.to_member_id as member_id,
           sum(st.amount) filter (where st.status = 'confirmed') as confirmed,
           sum(st.amount) filter (where st.status = 'pending') as pending
    from public.settlements st
    where st.event_id = p_event_id
    group by st.to_member_id
  )
  select m.id,
         coalesce(pd.amount, 0),
         coalesce(sh.amount, 0),
         coalesce(se.confirmed, 0),
         coalesce(re.confirmed, 0),
         coalesce(se.pending, 0),
         coalesce(re.pending, 0),
         coalesce(pd.amount, 0) - coalesce(sh.amount, 0) + coalesce(se.confirmed, 0) - coalesce(re.confirmed, 0)
  from members m
  left join paid pd on pd.member_id = m.id
  left join shared sh on sh.member_id = m.id
  left join sent se on se.member_id = m.id
  left join received re on re.member_id = m.id
$$;

-- Every member with their balance (spec §8). Members only. Includes people
-- who left or were removed, because their history still counts.
create or replace function public.get_event_balances(p_event_id uuid)
returns table (
  member_id uuid, display_name text, role text, status text, has_account boolean,
  paid numeric, share numeric, sent numeric, received numeric,
  pending_out numeric, pending_in numeric, net numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_event_member(p_event_id) then
    raise exception 'Only members of this event can see its balances' using errcode = '42501';
  end if;
  return query
  select b.member_id, em.display_name, em.role, em.status,
         (em.user_id is not null and em.status = 'active'),
         b.paid, b.share, b.sent, b.received, b.pending_out, b.pending_in, b.net
  from private.event_balances(p_event_id) b
  join public.event_members em on em.id = b.member_id
  order by b.net desc, em.display_name;
end;
$$;

-- ---------------------------------------------------------------------------
-- Settlement helpers
-- ---------------------------------------------------------------------------

-- Refuses a payment the current confirmed balances don't support
-- (checkSettlement in src/utils/money.js). p_exclude: a settlement to leave out.
create or replace function private.check_settlement_amount(
  p_event_id uuid, p_from uuid, p_to uuid, p_amount numeric, p_currency text
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from_net numeric;
  v_to_net   numeric;
  v_max      numeric;
begin
  select b.net into v_from_net from private.event_balances(p_event_id) b where b.member_id = p_from;
  select b.net into v_to_net from private.event_balances(p_event_id) b where b.member_id = p_to;
  if coalesce(v_from_net, 0) >= 0 then
    raise exception '% doesn''t owe anything right now', private.member_name(p_from) using errcode = 'P0001';
  end if;
  if coalesce(v_to_net, 0) <= 0 then
    raise exception '% isn''t owed anything right now', private.member_name(p_to) using errcode = 'P0001';
  end if;
  v_max := least(-v_from_net, v_to_net);
  if p_amount > v_max then
    raise exception 'That''s more than is outstanding. % can pay % at most %',
      private.member_name(p_from), private.member_name(p_to), private.money_label(v_max, p_currency)
      using errcode = 'P0001';
  end if;
end;
$$;

-- The member who may confirm or reject: the receiver, or a manager when the
-- receiver has no active account in the event.
create or replace function private.can_review_settlement(p_settlement public.settlements, p_actor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_actor = p_settlement.to_member_id
      or (
        private.has_event_role(p_settlement.event_id, array['organizer', 'admin'])
        and not exists (
          select 1 from public.event_members em
          where em.id = p_settlement.to_member_id and em.status = 'active' and em.user_id is not null
        )
      )
$$;

-- Who may attach proof or cancel: whoever recorded it, the payer, or a manager.
create or replace function private.can_change_settlement(p_settlement_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.settlements s
    where s.id = p_settlement_id
      and s.status = 'pending'
      and (private.current_member_id(s.event_id) in (s.created_by, s.from_member_id)
           or private.has_event_role(s.event_id, array['organizer', 'admin']))
  )
$$;

create or replace function private.settlement_label(p_settlement public.settlements, p_currency text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select private.money_label(p_settlement.amount, p_currency) || ' from '
         || private.member_name(p_settlement.from_member_id) || ' to ' || private.member_name(p_settlement.to_member_id)
$$;

-- ---------------------------------------------------------------------------
-- record_settlement
-- ---------------------------------------------------------------------------

create or replace function public.record_settlement(
  p_event_id         uuid,
  p_from_member_id   uuid,
  p_to_member_id     uuid,
  p_amount           numeric,
  p_idempotency_key  uuid,
  p_payment_method   text default 'cash',
  p_paid_at          timestamptz default null,
  p_reference_number text default null,
  p_notes            text default null
)
returns public.settlements
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor      uuid := private.current_member_id(p_event_id);
  v_event      public.events;
  v_settlement public.settlements;
  v_manager    boolean;
  v_reference  text := nullif(btrim(coalesce(p_reference_number, '')), '');
  v_notes      text := nullif(btrim(coalesce(p_notes, '')), '');
  v_confirmed  boolean;
begin
  if (select auth.uid()) is null or v_actor is null then
    raise exception 'Only members of this event can record payments' using errcode = '42501';
  end if;
  if p_idempotency_key is null then
    raise exception 'Missing request id' using errcode = 'P0001';
  end if;

  select * into v_settlement from public.settlements s
  where s.event_id = p_event_id and s.idempotency_key = p_idempotency_key;
  if found then
    if v_settlement.created_by <> v_actor then
      raise exception 'That request id is already in use' using errcode = 'P0001';
    end if;
    return v_settlement;
  end if;

  v_event := private.writable_event(p_event_id);
  v_manager := private.has_event_role(p_event_id, array['organizer', 'admin']);

  if p_from_member_id is null or p_to_member_id is null then
    raise exception 'Choose who paid and who received it' using errcode = 'P0001';
  end if;
  if p_from_member_id = p_to_member_id then
    raise exception 'Someone can''t pay themselves' using errcode = 'P0001';
  end if;
  if (select count(*) from public.event_members em
      where em.event_id = p_event_id and em.id in (p_from_member_id, p_to_member_id)) <> 2 then
    raise exception 'Both people must be part of this event' using errcode = 'P0001';
  end if;
  if not (v_manager or v_actor in (p_from_member_id, p_to_member_id)) then
    raise exception 'You can record only payments you made or received' using errcode = '42501';
  end if;

  perform private.money_value(p_amount::text, 'The amount');
  if p_payment_method is null or p_payment_method not in ('cash', 'upi', 'bank_transfer', 'other') then
    raise exception 'Choose how it was paid' using errcode = 'P0001';
  end if;
  if p_paid_at is not null and p_paid_at > now() + interval '1 day' then
    raise exception 'The payment date can''t be in the future' using errcode = 'P0001';
  end if;
  if char_length(v_reference) > 100 then
    raise exception 'Keep the reference under 100 characters' using errcode = 'P0001';
  end if;
  if char_length(v_notes) > 1000 then
    raise exception 'Keep the notes under 1,000 characters' using errcode = 'P0001';
  end if;

  -- One check at a time per event, so concurrent payments can't overshoot.
  perform pg_advisory_xact_lock(hashtextextended('settlements:' || p_event_id::text, 0));
  perform private.check_settlement_amount(p_event_id, p_from_member_id, p_to_member_id, p_amount, v_event.currency);

  v_confirmed := v_actor = p_to_member_id;

  insert into public.settlements (
    event_id, from_member_id, to_member_id, amount, status, payment_method, reference_number, notes,
    created_by, confirmed_by, paid_at, confirmed_at, idempotency_key
  ) values (
    p_event_id, p_from_member_id, p_to_member_id, p_amount,
    case when v_confirmed then 'confirmed' else 'pending' end,
    p_payment_method, v_reference, v_notes, v_actor,
    case when v_confirmed then v_actor end,
    coalesce(p_paid_at, now()),
    case when v_confirmed then now() end,
    p_idempotency_key
  )
  returning * into v_settlement;

  perform private.log_event_change(
    p_event_id, v_actor,
    case when v_confirmed then 'settlement.confirmed' else 'settlement.recorded' end,
    'settlement', v_settlement.id, null, to_jsonb(v_settlement),
    case when v_confirmed then 'settlement_confirmed' else 'settlement_recorded' end,
    case
      when v_confirmed then
        private.member_name(v_actor) || ' confirmed receiving ' || private.money_label(p_amount, v_event.currency)
          || ' from ' || private.member_name(p_from_member_id)
      when v_actor = p_from_member_id then
        private.member_name(v_actor) || ' marked ' || private.money_label(p_amount, v_event.currency)
          || ' as paid to ' || private.member_name(p_to_member_id)
          || ', waiting for ' || private.member_name(p_to_member_id) || ' to confirm'
      else
        private.member_name(v_actor) || ' recorded ' || private.settlement_label(v_settlement, v_event.currency)
          || ', waiting for ' || private.member_name(p_to_member_id) || ' to confirm'
    end
  );

  if v_confirmed then
    perform private.notify_member(
      p_from_member_id, v_actor,
      'Payment confirmed: ' || private.money_label(p_amount, v_event.currency),
      private.member_name(v_actor) || ' confirmed receiving ' || private.money_label(p_amount, v_event.currency)
        || ' from you in ' || v_event.name || '.',
      'settlement_confirmed'
    );
  else
    perform private.notify_member(
      p_to_member_id, v_actor,
      'Confirm a payment: ' || private.money_label(p_amount, v_event.currency),
      private.member_name(p_from_member_id) || ' marked ' || private.money_label(p_amount, v_event.currency)
        || ' as paid to you in ' || v_event.name || '. Confirm once you have received it.',
      'settlement_requested'
    );
  end if;

  return v_settlement;
end;
$$;

-- ---------------------------------------------------------------------------
-- confirm / reject / cancel
-- ---------------------------------------------------------------------------

create or replace function public.confirm_settlement(p_settlement_id uuid)
returns public.settlements
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old   public.settlements;
  v_new   public.settlements;
  v_event public.events;
  v_actor uuid;
begin
  select * into v_old from public.settlements s where s.id = p_settlement_id;
  v_actor := case when found then private.current_member_id(v_old.event_id) end;
  if (select auth.uid()) is null or v_actor is null or not private.can_review_settlement(v_old, v_actor) then
    raise exception 'Only the person receiving the money can confirm it' using errcode = '42501';
  end if;
  v_event := private.writable_event(v_old.event_id);

  perform pg_advisory_xact_lock(hashtextextended('settlements:' || v_old.event_id::text, 0));
  select * into v_old from public.settlements s where s.id = p_settlement_id for update;
  if v_old.status <> 'pending' then
    raise exception 'This payment is already %', v_old.status using errcode = 'P0001';
  end if;
  perform private.check_settlement_amount(v_old.event_id, v_old.from_member_id, v_old.to_member_id, v_old.amount, v_event.currency);

  update public.settlements s
  set status = 'confirmed', confirmed_by = v_actor, confirmed_at = now()
  where s.id = v_old.id
  returning * into v_new;

  perform private.log_event_change(
    v_old.event_id, v_actor, 'settlement.confirmed', 'settlement', v_old.id,
    jsonb_build_object('status', 'pending'), jsonb_build_object('status', 'confirmed'),
    'settlement_confirmed',
    case when v_actor = v_old.to_member_id
      then private.member_name(v_actor) || ' confirmed receiving ' || private.money_label(v_old.amount, v_event.currency)
             || ' from ' || private.member_name(v_old.from_member_id)
      else private.member_name(v_actor) || ' confirmed ' || private.settlement_label(v_old, v_event.currency)
             || ' for ' || private.member_name(v_old.to_member_id)
    end
  );
  perform private.notify_member(
    v_old.from_member_id, v_actor,
    'Payment confirmed: ' || private.money_label(v_old.amount, v_event.currency),
    private.member_name(v_actor) || ' confirmed your payment of ' || private.money_label(v_old.amount, v_event.currency)
      || ' to ' || private.member_name(v_old.to_member_id) || ' in ' || v_event.name || '.',
    'settlement_confirmed'
  );
  return v_new;
end;
$$;

create or replace function public.reject_settlement(p_settlement_id uuid, p_reason text)
returns public.settlements
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old    public.settlements;
  v_new    public.settlements;
  v_event  public.events;
  v_actor  uuid;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into v_old from public.settlements s where s.id = p_settlement_id for update;
  v_actor := case when found then private.current_member_id(v_old.event_id) end;
  if (select auth.uid()) is null or v_actor is null or not private.can_review_settlement(v_old, v_actor) then
    raise exception 'Only the person receiving the money can reject it' using errcode = '42501';
  end if;
  if v_old.status <> 'pending' then
    raise exception 'This payment is already %', v_old.status using errcode = 'P0001';
  end if;
  if v_reason is null then
    raise exception 'Say why, for example “not received yet”' using errcode = 'P0001';
  end if;
  if char_length(v_reason) > 1000 then
    raise exception 'Keep the reason under 1,000 characters' using errcode = 'P0001';
  end if;
  v_event := private.writable_event(v_old.event_id);

  update public.settlements s
  set status = 'rejected', confirmed_by = v_actor, confirmed_at = now(), review_note = v_reason
  where s.id = v_old.id
  returning * into v_new;

  perform private.log_event_change(
    v_old.event_id, v_actor, 'settlement.rejected', 'settlement', v_old.id,
    jsonb_build_object('status', 'pending'), jsonb_build_object('status', 'rejected', 'reason', v_reason),
    'settlement_rejected',
    private.member_name(v_actor) || ' rejected ' || private.settlement_label(v_old, v_event.currency)
  );
  perform private.notify_member(
    v_old.from_member_id, v_actor,
    'Payment not confirmed: ' || private.money_label(v_old.amount, v_event.currency),
    private.member_name(v_actor) || ' rejected your payment of ' || private.money_label(v_old.amount, v_event.currency)
      || ' in ' || v_event.name || '. “' || v_reason || '”',
    'settlement_rejected'
  );
  return v_new;
end;
$$;

create or replace function public.cancel_settlement(p_settlement_id uuid, p_reason text default null)
returns public.settlements
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old    public.settlements;
  v_new    public.settlements;
  v_event  public.events;
  v_actor  uuid;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into v_old from public.settlements s where s.id = p_settlement_id for update;
  v_actor := case when found then private.current_member_id(v_old.event_id) end;
  if (select auth.uid()) is null or v_actor is null then
    raise exception 'You can''t cancel this payment' using errcode = '42501';
  end if;
  if v_old.status <> 'pending' then
    raise exception 'Only pending payments can be cancelled; this one is %', v_old.status using errcode = 'P0001';
  end if;
  if not private.can_change_settlement(v_old.id) then
    raise exception 'Only whoever recorded it, the payer, the organizer or an admin can cancel it' using errcode = '42501';
  end if;
  if char_length(v_reason) > 1000 then
    raise exception 'Keep the reason under 1,000 characters' using errcode = 'P0001';
  end if;
  v_event := private.writable_event(v_old.event_id);

  update public.settlements s set status = 'cancelled', review_note = v_reason
  where s.id = v_old.id
  returning * into v_new;

  perform private.log_event_change(
    v_old.event_id, v_actor, 'settlement.cancelled', 'settlement', v_old.id,
    jsonb_build_object('status', 'pending'), jsonb_strip_nulls(jsonb_build_object('status', 'cancelled', 'reason', v_reason)),
    'settlement_cancelled',
    private.member_name(v_actor) || ' cancelled ' || private.settlement_label(v_old, v_event.currency)
  );
  if v_actor <> v_old.to_member_id then
    perform private.notify_member(
      v_old.to_member_id, v_actor,
      'Payment cancelled: ' || private.money_label(v_old.amount, v_event.currency),
      private.member_name(v_actor) || ' cancelled ' || private.settlement_label(v_old, v_event.currency)
        || ' in ' || v_event.name || '. Nothing to confirm.',
      'settlement_rejected'
    );
  end if;
  return v_new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Proof of payment (optional): upload to storage first, then attach.
-- ---------------------------------------------------------------------------

create or replace function public.attach_settlement_proof(p_settlement_id uuid, p_storage_path text)
returns public.settlements
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old   public.settlements;
  v_new   public.settlements;
  v_actor uuid;
begin
  select * into v_old from public.settlements s where s.id = p_settlement_id for update;
  v_actor := case when found then private.current_member_id(v_old.event_id) end;
  if (select auth.uid()) is null or v_actor is null or not private.can_change_settlement(v_old.id) then
    raise exception 'You can''t add proof to this payment' using errcode = '42501';
  end if;
  perform private.writable_event(v_old.event_id);
  if v_old.proof_path is not null then
    raise exception 'This payment already has proof attached' using errcode = 'P0001';
  end if;
  if coalesce(p_storage_path, '') !~ ('^' || v_old.event_id::text || '/' || v_old.id::text
                                     || '/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$') then
    raise exception 'The proof is stored in the wrong place' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from storage.objects o where o.bucket_id = 'settlement-proofs' and o.name = p_storage_path
  ) then
    raise exception 'The upload didn''t finish. Try again' using errcode = 'P0001';
  end if;

  update public.settlements s set proof_path = p_storage_path where s.id = v_old.id returning * into v_new;

  perform private.log_event_change(
    v_old.event_id, v_actor, 'settlement.proof_added', 'settlement', v_old.id,
    null, jsonb_build_object('proof_path', p_storage_path),
    'settlement_proof_added',
    private.member_name(v_actor) || ' added proof to a payment to ' || private.member_name(v_old.to_member_id)
  );
  return v_new;
end;
$$;

create policy "settlement proofs: members read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'settlement-proofs'
    and private.is_event_member(((storage.foldername(name))[1])::uuid)
  );

create policy "settlement proofs: payer or managers upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'settlement-proofs'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$'
    and exists (
      select 1 from public.settlements s
      where s.id = ((storage.foldername(name))[2])::uuid
        and s.event_id = ((storage.foldername(name))[1])::uuid
    )
    and private.can_change_settlement(((storage.foldername(name))[2])::uuid)
  );

create policy "settlement proofs: remove unreferenced"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'settlement-proofs'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$'
    and not exists (select 1 from public.settlements s where s.proof_path = name)
    and private.can_change_settlement(((storage.foldername(name))[2])::uuid)
  );

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke execute on function
  private.event_balances(uuid),
  private.check_settlement_amount(uuid, uuid, uuid, numeric, text),
  private.can_review_settlement(public.settlements, uuid),
  private.settlement_label(public.settlements, text),
  private.can_change_settlement(uuid)
from public, anon, authenticated;

-- The storage policies above run as the caller.
grant execute on function private.can_change_settlement(uuid) to authenticated, service_role;

revoke execute on function
  public.get_event_balances(uuid),
  public.record_settlement(uuid, uuid, uuid, numeric, uuid, text, timestamptz, text, text),
  public.confirm_settlement(uuid),
  public.reject_settlement(uuid, text),
  public.cancel_settlement(uuid, text),
  public.attach_settlement_proof(uuid, text)
from public, anon;

grant execute on function
  public.get_event_balances(uuid),
  public.record_settlement(uuid, uuid, uuid, numeric, uuid, text, timestamptz, text, text),
  public.confirm_settlement(uuid),
  public.reject_settlement(uuid, text),
  public.cancel_settlement(uuid, text),
  public.attach_settlement_proof(uuid, text)
to authenticated, service_role;
