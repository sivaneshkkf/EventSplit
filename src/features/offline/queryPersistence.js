/**
 * Keeps the last copy of the reads the app needs to open offline (spec §16:
 * offline shell, and the expense form needs the event, its people and the
 * categories). A query is saved to IndexedDB whenever it loads, for the
 * signed-in user only, and put back into the cache when the app starts.
 *
 * - Only the keys below are kept. Receipt and proof links expire and are left out.
 * - A restored copy never replaces data already loaded in this session.
 * - Older than MAX_AGE_MS: not restored.
 * - Everything is deleted on sign-out or when another user signs in.
 *
 * Saved copies are only shown. Every change still goes to the server, which
 * checks it against the current data.
 */

export const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000

const PERSISTED = [
  (key) => key[0] === 'profile',
  (key) => key[0] === 'membership',
  (key) => key[0] === 'categories',
  (key) => key[0] === 'notifications',
  (key) => key[0] === 'directory',
  (key) =>
    key[0] === 'events' &&
    [
      'mine',
      'detail',
      'summary',
      'members',
      'roster',
      'expenses',
      'balances',
      'settlements',
      'collection',
      'dashboard',
      'stats',
    ].includes(key[1]),
]

export const shouldPersist = (queryKey) => Array.isArray(queryKey) && PERSISTED.some((test) => test(queryKey))

const keyOf = (queryKey) => JSON.stringify(queryKey)

/** Puts saved copies back into the query cache. Returns how many were restored. */
export async function restoreQueries(queryClient, store, userId, now = Date.now()) {
  const rows = await store.where('userId').equals(userId).toArray()
  let restored = 0
  for (const row of rows) {
    if (now - row.updatedAt > MAX_AGE_MS || !shouldPersist(row.queryKey)) continue
    if (queryClient.getQueryData(row.queryKey) !== undefined) continue
    queryClient.setQueryData(row.queryKey, row.data, { updatedAt: row.updatedAt })
    restored += 1
  }
  return restored
}

/** Saves each kept query when it loads. Returns the unsubscribe function. */
export function persistQueries(queryClient, store, userId) {
  return queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action?.type !== 'success') return
    const { queryKey, state } = event.query
    if (!shouldPersist(queryKey) || state.data === undefined) return
    store
      .put({ key: keyOf(queryKey), queryKey, userId, data: state.data, updatedAt: state.dataUpdatedAt || Date.now() })
      .catch(() => {}) // storage full or unavailable: the app still works online
  })
}

export const clearPersistedQueries = (store) => store.clear()
