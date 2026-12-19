import { isNetworkError } from '@/utils/errors'
import { toPaise } from '@/utils/money'

/**
 * Offline expense creation (spec §16.1).
 *
 * 1. The form already has a client-generated UUID for the expense.
 * 2–3. Offline, the expense is saved to IndexedDB as PENDING_SYNC
 *      (`status: 'pending_sync'`), receipts included.
 * 4. The expense list shows it, marked as waiting, never counted in totals.
 * 5–6. When the connection returns it is sent with that same id.
 *      `create_expense` treats the id as an idempotency key: if an earlier
 *      attempt already reached the server, it returns that expense instead
 *      of creating a second one.
 * 7. The server validates it as it would any expense.
 * 8–9. The server's answer is stored on the draft and it becomes SYNCED.
 *
 * Conflicts are never resolved silently. If the expense the server returns
 * was changed since (a newer version, or different details), the draft is
 * marked `conflict` and keeps both versions until the user chooses.
 *
 * `store` is a Dexie table (db.expenseDrafts) or anything with the same
 * methods; `api` is { create(eventId, values, { expenseId }), upload(eventId, expenseId, files), update(id, version, values) }.
 */

export const DRAFT_STATUS = {
  pending_sync: { label: 'Waiting to sync', tone: 'pending' },
  failed: { label: 'Not saved', tone: 'pay' },
  conflict: { label: 'Needs your choice', tone: 'pay' },
  synced: { label: 'Synced', tone: 'receive' },
}

export async function queueExpense(store, { eventId, userId, expenseId, values, files = [] }) {
  const draft = {
    id: expenseId,
    eventId,
    userId,
    values,
    receipts: files.map((file) => ({ name: file.name, type: file.type, blob: file })),
    status: 'pending_sync',
    error: null,
    server: null,
    createdAt: new Date().toISOString(),
    syncedAt: null,
  }
  await store.put(draft)
  return draft
}

/** The user's drafts, oldest first; for one event when eventId is given. */
export async function listExpenseDrafts(store, { userId, eventId = null }) {
  const rows = await store.where('userId').equals(userId).toArray()
  return rows
    .filter((row) => !eventId || row.eventId === eventId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

/** What the server holds, kept on the draft so both versions can be shown side by side. */
export const serverSnapshot = (expense) => ({
  id: expense.id,
  title: expense.title,
  amount: String(expense.amount),
  expenseDate: expense.expense_date,
  status: expense.status,
  version: expense.version,
  updatedAt: expense.updated_at ?? null,
})

/**
 * Did the server keep exactly what this device sent? A newer version means
 * someone edited it after an earlier attempt reached the server.
 */
export function matchesServer(values, expense) {
  if ((expense.version ?? 1) > 1) return false
  try {
    return (
      String(expense.title ?? '').trim() === String(values.title ?? '').trim() &&
      toPaise(String(expense.amount)) === toPaise(String(values.amount).trim()) &&
      (expense.expense_date ?? null) === (values.expenseDate ?? null)
    )
  } catch {
    return false
  }
}

let running = null

/**
 * Sends every pending draft of the user. One sync at a time: a second call
 * while one runs gets the same result. Returns
 * { synced, failed, conflicts, offline, receiptFailures, results: [{ id, eventId, status, serverStatus }] }.
 */
export function syncExpenseDrafts(store, userId, api) {
  if (running) return running
  running = runSync(store, userId, api).finally(() => {
    running = null
  })
  return running
}

async function runSync(store, userId, api) {
  const result = { synced: 0, failed: 0, conflicts: 0, offline: false, receiptFailures: 0, results: [] }
  for (const draft of await listExpenseDrafts(store, { userId })) {
    if (draft.status !== 'pending_sync') continue
    let expense
    try {
      expense = await api.create(draft.eventId, draft.values, { expenseId: draft.id })
    } catch (error) {
      if (isNetworkError(error)) {
        result.offline = true
        break
      }
      await store.put({ ...draft, status: 'failed', error: error?.message ?? 'The server refused this expense' })
      result.failed += 1
      result.results.push({ id: draft.id, eventId: draft.eventId, status: 'failed' })
      continue
    }

    if (!matchesServer(draft.values, expense)) {
      await store.put({ ...draft, status: 'conflict', server: serverSnapshot(expense), error: null })
      result.conflicts += 1
      result.results.push({ id: draft.id, eventId: draft.eventId, status: 'conflict' })
      continue
    }

    let receiptError = null
    if (draft.receipts?.length) {
      const files = draft.receipts.map((r) => toFile(r))
      try {
        const { failed } = await api.upload(draft.eventId, expense.id, files)
        if (failed.length) receiptError = `${failed.length} receipt${failed.length === 1 ? '' : 's'} didn't upload`
      } catch (error) {
        receiptError = error?.message ?? 'The receipts didn’t upload'
      }
      if (receiptError) result.receiptFailures += 1
    }
    await store.put({
      ...draft,
      status: 'synced',
      server: serverSnapshot(expense),
      error: receiptError,
      receipts: receiptError ? draft.receipts : [],
      syncedAt: new Date().toISOString(),
    })
    result.synced += 1
    result.results.push({ id: draft.id, eventId: draft.eventId, status: 'synced', serverStatus: expense.status })
  }
  return result
}

const toFile = ({ blob, name, type }) =>
  typeof File !== 'undefined' && !(blob instanceof File) ? new File([blob], name, { type }) : blob

/**
 * The user's choice on a conflict.
 * 'server': keep what the server has; the local copy is dropped.
 * 'mine':   save this device's version over it, but only if the server is
 *           still at the version that was shown (update_expense checks), so
 *           an even newer change is never overwritten.
 */
export async function resolveConflict(store, id, choice, api) {
  const draft = await store.get(id)
  if (!draft || draft.status !== 'conflict') return null
  if (choice === 'server') {
    await store.put({ ...draft, status: 'synced', error: null, receipts: [], syncedAt: new Date().toISOString() })
    return { status: 'synced' }
  }
  const expense = await api.update(draft.id, draft.server.version, draft.values)
  await store.put({
    ...draft,
    status: 'synced',
    server: serverSnapshot(expense),
    error: null,
    receipts: [],
    syncedAt: new Date().toISOString(),
  })
  return { status: 'synced', expense }
}

/** Sends a failed draft again (after the cause was fixed). */
export async function retryExpenseDraft(store, id) {
  const draft = await store.get(id)
  if (draft) await store.put({ ...draft, status: 'pending_sync', error: null })
}

export const discardExpenseDraft = (store, id) => store.delete(id)

/** Synced drafts are dropped once the server's list shows the expense; they only bridge the gap until then. */
export async function pruneSyncedDrafts(store, drafts, serverIds) {
  const ids = new Set(serverIds)
  const done = drafts.filter((d) => d.status === 'synced' && ids.has(d.id) && !d.error)
  await Promise.all(done.map((d) => store.delete(d.id)))
  return done.length
}
