import { PROOF_BUCKET, RECEIPT_MAX_BYTES, RECEIPT_MIME_TYPES, RECEIPT_URL_TTL_SECONDS } from '@/config/constants'
import { paiseToDecimalString, toPaise, toSignedPaise } from '@/utils/money'
import { requireSupabase } from './supabase'

/**
 * Balances and settlements (spec §8, §9). Balances come from the database
 * (get_event_balances: approved expenses and confirmed payments only); every
 * payment change is an RPC that checks who may do it and writes the audit log
 * (migration 20261217160000).
 */

/** Per member: paid, share, sent, received, pending in/out and net, as integer paise. */
export async function getBalances(eventId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_event_balances', { p_event_id: eventId })
  if (error) throw error
  return (data ?? []).map((row) => ({
    memberId: row.member_id,
    name: row.display_name,
    role: row.role,
    status: row.status,
    hasAccount: row.has_account,
    paidPaise: toPaise(row.paid),
    sharePaise: toPaise(row.share),
    sentPaise: toPaise(row.sent),
    receivedPaise: toPaise(row.received),
    pendingOutPaise: toPaise(row.pending_out),
    pendingInPaise: toPaise(row.pending_in),
    netPaise: toSignedPaise(row.net),
    /** Advance contributions (collection payments + adjustments in) and money returned (refunds + adjustments out). */
    contributedPaise: toPaise(row.contributed ?? 0),
    returnedPaise: toPaise(row.returned ?? 0),
  }))
}

/** Every payment recorded in the event, newest first. */
export async function listSettlements(eventId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('settlements')
    .select(
      'id, event_id, from_member_id, to_member_id, amount, status, payment_method, reference_number, notes, review_note, proof_path, created_by, confirmed_by, paid_at, confirmed_at, created_at',
    )
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data ?? []
}

/** `idempotencyKey` is generated once per form, so a retried submit returns the same payment. */
export async function recordSettlement(eventId, values, { idempotencyKey }) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('record_settlement', {
    p_event_id: eventId,
    p_from_member_id: values.fromMemberId,
    p_to_member_id: values.toMemberId,
    p_amount: paiseToDecimalString(toPaise(values.amount)),
    p_idempotency_key: idempotencyKey,
    p_payment_method: values.method,
    p_paid_at: values.paidOn ? new Date(`${values.paidOn}T12:00:00`).toISOString() : null,
    p_reference_number: values.reference?.trim() || null,
    p_notes: values.notes?.trim() || null,
  })
  if (error) throw error
  return data
}

export async function confirmSettlement(settlementId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('confirm_settlement', { p_settlement_id: settlementId })
  if (error) throw error
  return data
}

export async function rejectSettlement(settlementId, reason) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('reject_settlement', { p_settlement_id: settlementId, p_reason: reason })
  if (error) throw error
  return data
}

export async function cancelSettlement(settlementId, reason = null) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('cancel_settlement', {
    p_settlement_id: settlementId,
    p_reason: reason?.trim() || null,
  })
  if (error) throw error
  return data
}

// ---------------------------------------------------------------------------
// Proof of payment (private bucket, signed URLs only)
// ---------------------------------------------------------------------------

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }

export function validateProofFile(file) {
  if (!file) return null
  if (!RECEIPT_MIME_TYPES.includes(file.type)) return 'Proof must be a JPG, PNG or PDF file.'
  if (file.size > RECEIPT_MAX_BYTES) return 'Proof must be 5 MB or smaller.'
  if (file.size === 0) return 'That file is empty.'
  return null
}

/** Uploads to {event_id}/{settlement_id}/{uuid}.{ext}, then attaches it; removes the file if attaching fails. */
export async function uploadSettlementProof(eventId, settlementId, file) {
  const message = validateProofFile(file)
  if (message) throw new Error(message)
  const supabase = requireSupabase()
  const path = `${eventId}/${settlementId}/${crypto.randomUUID()}.${EXTENSIONS[file.type]}`
  const { error: uploadError } = await supabase.storage
    .from(PROOF_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false })
  if (uploadError) throw uploadError
  const { data, error } = await supabase.rpc('attach_settlement_proof', {
    p_settlement_id: settlementId,
    p_storage_path: path,
  })
  if (error) {
    await supabase.storage.from(PROOF_BUCKET).remove([path])
    throw error
  }
  return data
}

/** Short-lived signed URLs for proof paths: { [path]: url }. */
export async function getProofUrls(paths) {
  const unique = [...new Set(paths.filter(Boolean))]
  if (!unique.length) return {}
  const supabase = requireSupabase()
  const { data, error } = await supabase.storage.from(PROOF_BUCKET).createSignedUrls(unique, RECEIPT_URL_TTL_SECONDS)
  if (error) throw error
  return Object.fromEntries((data ?? []).filter((item) => item.signedUrl).map((item) => [item.path, item.signedUrl]))
}

// ---------------------------------------------------------------------------
// Audit history (organizer and admins; RLS returns nothing to others)
// ---------------------------------------------------------------------------

export async function listAuditLog(eventId, { limit = 100 } = {}) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('audit_logs')
    .select('id, actor_id, action, entity_type, entity_id, old_values, new_values, created_at')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data ?? []
}
