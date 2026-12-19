import {
  FUND_PAYER_ID,
  RECEIPT_BUCKET,
  RECEIPT_MAX_BYTES,
  RECEIPT_MIME_TYPES,
  RECEIPT_URL_TTL_SECONDS,
} from '@/config/constants'
import { paiseToDecimalString, toPaise } from '@/utils/money'
import { requireSupabase } from './supabase'

/**
 * Expenses (spec §6). Reads go through RLS (members of the event); every
 * write is an RPC that checks the caller's role, validates the money, and
 * writes the audit log in the same transaction (migration 20261217150000).
 */

const EXPENSE_COLUMNS =
  'id, event_id, title, description, notes, amount, category_id, expense_date, status, submitted_by, approved_by, approved_at, version, created_at, updated_at, ' +
  'category:expense_categories(id, name, icon, is_default), ' +
  'payments:expense_payments(member_id, amount, source), ' +
  'splits:expense_splits(member_id, share_amount, split_type, percentage, weight)'

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

/** Default categories, your own custom ones, and any in use in your events. */
export async function listCategories() {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('expense_categories')
    .select('id, name, icon, is_default, created_by')
    .order('is_default', { ascending: false })
    .order('name', { ascending: true })
  if (error) throw error
  return data ?? []
}

/** Creates a custom category for you (or returns the existing one with that name). */
export async function createCategory(name) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('create_expense_category', { p_name: name })
  if (error) throw error
  return data
}

/** Deletes one of your custom categories. One that's in use can't be deleted. */
export async function deleteCategory(categoryId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.from('expense_categories').delete().eq('id', categoryId).select('id')
  if (error) {
    if (error.code === '23503') throw new Error("This category is used by an expense, so it can't be deleted.")
    throw error
  }
  if (!data?.length) throw new Error('Only your own custom categories can be deleted.')
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/** Every expense in the event with its payers and shares, newest first. */
export async function listExpenses(eventId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('expenses')
    .select(`${EXPENSE_COLUMNS}, attachments(count)`)
    .eq('event_id', eventId)
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((row) => ({
    ...row,
    attachment_count: row.attachments?.[0]?.count ?? 0,
    attachments: undefined,
  }))
}

/** One expense with its receipts, review history and revisions. */
export async function getExpense(eventId, expenseId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('expenses')
    .select(
      `${EXPENSE_COLUMNS}, ` +
        'attachments(id, storage_path, file_name, file_type, file_size, uploaded_by, created_at), ' +
        'approvals:expense_approvals(id, reviewer_id, decision, comments, reviewed_at), ' +
        'revisions:expense_revisions(id, revision_number, changed_by, created_at)',
    )
    .eq('event_id', eventId)
    .eq('id', expenseId)
    .maybeSingle()
  if (error) throw error
  if (!data) {
    const notFound = new Error("This expense doesn't exist or isn't part of this event.")
    notFound.code = 'NOT_FOUND'
    throw notFound
  }
  return data
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

const decimal = (value) => paiseToDecimalString(toPaise(value))

/**
 * Form values → RPC arguments. Amounts are sent as exact decimal strings.
 * For equal, percentage and weighted splits the server computes the shares
 * itself, so only the inputs are sent.
 */
export function toExpenseArgs(values) {
  const splits = values.splits.map((row) => {
    const base = { member_id: row.memberId }
    if (values.splitType === 'custom') return { ...base, share_amount: decimal(row.amount) }
    if (values.splitType === 'percentage') return { ...base, percentage: String(row.percent).trim() }
    if (values.splitType === 'weighted') return { ...base, weight: String(row.weight).trim() }
    return base
  })
  return {
    p_title: values.title.trim(),
    p_amount: decimal(values.amount),
    p_category_id: values.categoryId,
    p_expense_date: values.expenseDate,
    p_payments: values.payments.map((row) =>
      row.memberId === FUND_PAYER_ID
        ? { source: 'fund', amount: decimal(row.amount) }
        : { member_id: row.memberId, amount: decimal(row.amount) },
    ),
    p_split_type: values.splitType,
    p_splits: splits,
    p_description: values.description?.trim() || null,
    p_notes: values.notes?.trim() || null,
  }
}

/** `expenseId` is generated by the caller once per form, so a retried submit can't create a duplicate. */
export async function createExpense(eventId, values, { expenseId }) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('create_expense', {
    p_event_id: eventId,
    p_expense_id: expenseId,
    ...toExpenseArgs(values),
  })
  if (error) throw error
  return data
}

/** `version` is the one the form was loaded with; the server refuses the edit if it moved on. */
export async function updateExpense(expenseId, version, values) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('update_expense', {
    p_expense_id: expenseId,
    p_version: version,
    ...toExpenseArgs(values),
  })
  if (error) throw error
  return data
}

export async function approveExpense(expenseId, version, comments = null) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('approve_expense', {
    p_expense_id: expenseId,
    p_version: version,
    p_comments: comments?.trim() || null,
  })
  if (error) throw error
  return data
}

export async function rejectExpense(expenseId, version, reason) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('reject_expense', {
    p_expense_id: expenseId,
    p_version: version,
    p_reason: reason,
  })
  if (error) throw error
  return data
}

export async function voidExpense(expenseId, reason = null) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('void_expense', {
    p_expense_id: expenseId,
    p_reason: reason?.trim() || null,
  })
  if (error) throw error
  return data
}

// ---------------------------------------------------------------------------
// Receipts (private bucket, signed URLs only)
// ---------------------------------------------------------------------------

const RECEIPT_EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }

/** Checks a chosen receipt before uploading it. Returns an error message or null. */
export function validateReceiptFile(file) {
  if (!file) return 'Choose a file.'
  if (!RECEIPT_MIME_TYPES.includes(file.type)) return `${file.name}: receipts must be JPG, PNG or PDF files.`
  if (file.size > RECEIPT_MAX_BYTES) return `${file.name} is larger than 5 MB.`
  if (file.size === 0) return `${file.name} is empty.`
  return null
}

/**
 * Uploads one receipt to {event_id}/{expense_id}/{uuid}.{ext}, then records
 * it. If recording fails, the uploaded file is removed again.
 */
export async function uploadReceipt(eventId, expenseId, file) {
  const message = validateReceiptFile(file)
  if (message) throw new Error(message)
  const supabase = requireSupabase()
  const path = `${eventId}/${expenseId}/${crypto.randomUUID()}.${RECEIPT_EXTENSIONS[file.type]}`
  const { error: uploadError } = await supabase.storage
    .from(RECEIPT_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false })
  if (uploadError) throw uploadError

  const { data, error } = await supabase.rpc('add_expense_attachment', {
    p_expense_id: expenseId,
    p_storage_path: path,
    p_file_name: file.name,
    p_file_type: file.type,
    p_file_size: file.size,
  })
  if (error) {
    await supabase.storage.from(RECEIPT_BUCKET).remove([path])
    throw error
  }
  return data
}

/** Uploads several receipts one by one; returns the ones that failed instead of stopping. */
export async function uploadReceipts(eventId, expenseId, files) {
  const failed = []
  for (const file of files) {
    try {
      await uploadReceipt(eventId, expenseId, file)
    } catch (error) {
      failed.push({ file, error })
    }
  }
  return { failed }
}

/** Removes the record, then the file (best effort: a leftover file is private and unreferenced). */
export async function removeReceipt(attachmentId) {
  const supabase = requireSupabase()
  const { data: path, error } = await supabase.rpc('remove_expense_attachment', { p_attachment_id: attachmentId })
  if (error) throw error
  const { error: removeError } = await supabase.storage.from(RECEIPT_BUCKET).remove([path])
  if (removeError) console.warn('Could not remove a receipt file', removeError)
}

/** Short-lived signed URLs for receipt paths: { [path]: url }. */
export async function getReceiptUrls(paths) {
  const unique = [...new Set(paths.filter(Boolean))]
  if (!unique.length) return {}
  const supabase = requireSupabase()
  const { data, error } = await supabase.storage.from(RECEIPT_BUCKET).createSignedUrls(unique, RECEIPT_URL_TTL_SECONDS)
  if (error) throw error
  return Object.fromEntries((data ?? []).filter((item) => item.signedUrl).map((item) => [item.path, item.signedUrl]))
}
