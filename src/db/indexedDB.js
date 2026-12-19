import Dexie from 'dexie'

/**
 * Local IndexedDB store (spec §16). Nothing here is ever treated as the
 * truth about money: the server decides, and local rows only wait for it.
 *
 * collectionDrafts: initial-collection payments entered offline.
 *   { id (also the idempotency key), eventId, values, createdAt, status: 'pending' | 'failed', error }
 * expenseDrafts: expenses created offline (spec §16.1).
 *   { id (the expense id, also the idempotency key), eventId, userId, values, receipts: [{ name, type, blob }],
 *     status: 'pending_sync' | 'synced' | 'failed' | 'conflict', error, server, createdAt, syncedAt }
 * queryCache: the last copy of selected server reads, so the app opens offline.
 *   { key (JSON of the query key), queryKey, userId, data, updatedAt }. Cleared on sign-out.
 */
export const db = new Dexie('eventsplit')

db.version(1).stores({
  collectionDrafts: 'id, eventId, createdAt',
})

db.version(2).stores({
  collectionDrafts: 'id, eventId, createdAt',
  expenseDrafts: 'id, eventId, userId, status, createdAt',
  queryCache: 'key, userId, updatedAt',
})
