import { COLLECTION_RECEIPT_BUCKET, RECEIPT_URL_TTL_SECONDS } from '@/config/constants'
import { paiseToDecimalString, toPaise, toSignedPaise } from '@/utils/money'
import { validateProofFile } from './settlement.service'
import { requireSupabase } from './supabase'

/**
 * Initial collection and the event fund (INITIAL_COLLECTION_SPEC.md). Every
 * write is an RPC that checks the caller's role, locks the event's fund,
 * validates against stored totals and writes the payment, its ledger row and
 * the audit log together (migration 20261217180000). Money crosses the wire
 * as exact decimal strings and comes back as integer paise.
 */

const decimal = (paise) => paiseToDecimalString(paise)
const paise = (value) => toPaise(value ?? 0)

/** The collection screen's data: settings, fund totals and one row per member. */
export async function getCollection(eventId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_event_collection', { p_event_id: eventId })
  if (error) throw error
  return mapCollection(data)
}

export function mapCollection(data) {
  const s = data?.settings
  const f = data?.fund
  return {
    settings: s
      ? {
          enabled: s.enabled,
          collectionType: s.collection_type,
          defaultPaise: paise(s.default_amount),
          deadline: s.deadline ?? null,
          status: s.status,
          closedAt: s.closed_at ?? null,
        }
      : null,
    fund: f
      ? {
          balancePaise: toSignedPaise(f.balance),
          collectedPaise: paise(f.collected),
          reversedPaise: paise(f.reversed),
          spentPaise: toSignedPaise(f.spent),
          refundedPaise: paise(f.refunded),
          carriedForwardPaise: paise(f.carried_forward),
          adjustedInPaise: paise(f.adjusted_in),
          adjustedOutPaise: paise(f.adjusted_out),
          pendingSpendingPaise: paise(f.pending_spending),
          transactionCount: f.transaction_count ?? 0,
        }
      : null,
    members: (data?.members ?? []).map((m) => ({
      memberId: m.member_id,
      name: m.display_name,
      role: m.role,
      status: m.status,
      hasAccount: m.has_account,
      expectedPaise: paise(m.expected),
      isCustom: Boolean(m.is_custom),
      receivedPaise: paise(m.received),
      refundedPaise: paise(m.refunded),
      adjustedInPaise: paise(m.adjusted_in),
      adjustedOutPaise: paise(m.adjusted_out),
      paymentCount: m.payment_count ?? 0,
      lastPaymentDate: m.last_payment_date ?? null,
    })),
  }
}

/** One member's payments (with reversals) and refunds/adjustments. The member themselves or managers. */
export async function getMemberHistory(memberId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_member_collection_history', { p_member_id: memberId })
  if (error) throw error
  return {
    payments: (data?.payments ?? []).map((p) => ({ ...p, amountPaise: paise(p.amount) })),
    returns: (data?.returns ?? []).map((t) => ({ ...t, amountPaise: paise(t.amount) })),
  }
}

/**
 * Every collection payment of the event as its own record, newest first
 * (reversed ones included, with who reversed it and why). Managers get all;
 * others only their own (list_collection_payments).
 */
export async function listCollectionPayments(eventId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('list_collection_payments', { p_event_id: eventId })
  if (error) throw error
  return (data ?? []).map((p) => ({ ...p, amountPaise: paise(p.amount) }))
}

/** The fund ledger with its running balance, oldest first. */
export async function getFundLedger(eventId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_fund_ledger', { p_event_id: eventId })
  if (error) throw error
  return (data ?? []).map((row) => ({
    ...row,
    amountPaise: paise(row.amount),
    balancePaise: toSignedPaise(row.balance),
  }))
}

/** settings: { enabled, collectionType, defaultAmount (decimal string), deadline }. */
export async function setupCollection(eventId, settings) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('setup_event_collection', {
    p_event_id: eventId,
    p_enabled: Boolean(settings.enabled),
    p_collection_type: settings.collectionType ?? 'fixed',
    p_default_amount: settings.enabled ? decimal(toPaise(settings.defaultAmount)) : null,
    p_deadline: settings.deadline || null,
  })
  if (error) throw error
  return data
}

/** null puts the member back on the default amount. */
export async function updateContribution(memberId, expectedAmount) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('update_member_contribution', {
    p_member_id: memberId,
    p_expected_amount: expectedAmount === null ? null : decimal(toPaise(expectedAmount)),
  })
  if (error) throw error
  return data
}

export async function setCollectionStatus(eventId, status) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('set_collection_status', { p_event_id: eventId, p_status: status })
  if (error) throw error
  return data
}

/** values: { memberId, amount, method, paidOn, reference, notes }. The key makes a retry return the same payment. */
export async function recordCollectionPayment(eventId, values, { idempotencyKey }) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('record_collection_payment', {
    p_event_id: eventId,
    p_member_id: values.memberId,
    p_amount: decimal(toPaise(values.amount)),
    p_idempotency_key: idempotencyKey,
    p_payment_method: values.method,
    p_payment_date: values.paidOn || null,
    p_reference_number: values.reference?.trim() || null,
    p_notes: values.notes?.trim() || null,
  })
  if (error) throw error
  return data
}

/**
 * Quick collection entry. items: [{ memberId, amount, reference, notes, idempotencyKey }].
 * Returns { results: [{ memberId, status: 'recorded' | 'duplicate' | 'failed', message }], recordedCount, recordedPaise }.
 */
export async function recordBulkCollection(eventId, { items, method, paidOn }) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('record_bulk_collection', {
    p_event_id: eventId,
    p_items: items.map((item) => ({
      member_id: item.memberId,
      amount: decimal(toPaise(item.amount)),
      idempotency_key: item.idempotencyKey,
      reference_number: item.reference?.trim() || null,
      notes: item.notes?.trim() || null,
    })),
    p_payment_method: method,
    p_payment_date: paidOn || null,
  })
  if (error) throw error
  return {
    results: (data?.results ?? []).map((r) => ({
      memberId: r.member_id,
      status: r.status,
      message: r.message ?? null,
      paymentId: r.payment_id ?? null,
    })),
    recordedCount: data?.recorded_count ?? 0,
    recordedPaise: paise(data?.recorded_total),
  }
}

export async function reverseCollectionPayment(paymentId, reason) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('reverse_collection_payment', {
    p_payment_id: paymentId,
    p_reason: reason?.trim() || null,
  })
  if (error) throw error
  return data
}

/** values: { memberId, amount, method, paidOn, reference, notes }. method may be 'carried_forward'. */
export async function recordRefund(eventId, values, { idempotencyKey }) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('record_collection_refund', {
    p_event_id: eventId,
    p_member_id: values.memberId,
    p_amount: decimal(toPaise(values.amount)),
    p_idempotency_key: idempotencyKey,
    p_payment_method: values.method,
    p_refund_date: values.paidOn || null,
    p_reference_number: values.reference?.trim() || null,
    p_notes: values.notes?.trim() || null,
  })
  if (error) throw error
  return data
}

/** values: { memberId, direction: 'in' | 'out', amount, reason, paidOn }. */
export async function recordAdjustment(eventId, values, { idempotencyKey }) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('record_fund_adjustment', {
    p_event_id: eventId,
    p_member_id: values.memberId,
    p_direction: values.direction,
    p_amount: decimal(toPaise(values.amount)),
    p_reason: values.reason?.trim() || null,
    p_idempotency_key: idempotencyKey,
    p_date: values.paidOn || null,
  })
  if (error) throw error
  return data
}

// ---------------------------------------------------------------------------
// Receipts (private bucket, signed URLs only)
// ---------------------------------------------------------------------------

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }

/** Uploads to {event_id}/{payment_id}/{uuid}.{ext}, then attaches it; removes the file if attaching fails. */
export async function uploadCollectionReceipt(eventId, paymentId, file) {
  const message = validateProofFile(file)
  if (message) throw new Error(message.replace('Proof', 'The receipt'))
  const supabase = requireSupabase()
  const path = `${eventId}/${paymentId}/${crypto.randomUUID()}.${EXTENSIONS[file.type]}`
  const { error: uploadError } = await supabase.storage
    .from(COLLECTION_RECEIPT_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false })
  if (uploadError) throw uploadError
  const { data, error } = await supabase.rpc('attach_collection_receipt', {
    p_payment_id: paymentId,
    p_storage_path: path,
  })
  if (error) {
    await supabase.storage.from(COLLECTION_RECEIPT_BUCKET).remove([path])
    throw error
  }
  return data
}

export async function getCollectionReceiptUrl(path) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.storage
    .from(COLLECTION_RECEIPT_BUCKET)
    .createSignedUrl(path, RECEIPT_URL_TTL_SECONDS)
  if (error) throw error
  return data.signedUrl
}
