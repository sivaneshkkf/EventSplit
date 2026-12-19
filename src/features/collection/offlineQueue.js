import { isNetworkError } from '@/utils/errors'

/**
 * Offline-safe collection payments (INITIAL_COLLECTION_SPEC §18). A payment
 * entered while offline is saved as a draft with its own idempotency key and
 * shown as "waiting to sync", never as received. When the connection returns
 * each draft is sent with that same key, so a draft that reached the server
 * before the connection dropped comes back as the payment already recorded,
 * never as a second one. A draft the server refuses stays, marked failed, for
 * the organizer to fix or discard.
 *
 * `store` is a Dexie table (db.collectionDrafts) or anything with the same
 * methods (tests pass an in-memory one).
 */

export async function queueDraft(store, eventId, values) {
  const draft = {
    id: crypto.randomUUID(),
    eventId,
    values,
    createdAt: new Date().toISOString(),
    status: 'pending',
    error: null,
  }
  await store.put(draft)
  return draft
}

export async function listDrafts(store, eventId) {
  const rows = await store.where('eventId').equals(eventId).toArray()
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export const discardDraft = (store, id) => store.delete(id)

/**
 * Sends every pending draft of the event. send(values, { idempotencyKey }) records one payment.
 * Returns { synced, failed, offline }: offline = stopped because the network is still down.
 */
export async function syncDrafts(store, eventId, send) {
  const result = { synced: 0, failed: 0, offline: false }
  for (const draft of await listDrafts(store, eventId)) {
    if (draft.status !== 'pending') continue
    try {
      await send(draft.values, { idempotencyKey: draft.id })
      await store.delete(draft.id)
      result.synced += 1
    } catch (error) {
      if (isNetworkError(error)) {
        result.offline = true
        break
      }
      await store.put({ ...draft, status: 'failed', error: error?.message ?? 'The server refused this payment' })
      result.failed += 1
    }
  }
  return result
}

/** Puts a failed draft back in the queue (after the organizer fixed the cause). */
export async function retryDraft(store, id) {
  const draft = await store.get(id)
  if (draft) await store.put({ ...draft, status: 'pending', error: null })
}
