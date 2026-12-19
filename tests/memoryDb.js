/**
 * An in-memory stand-in for a Dexie table (jsdom has no IndexedDB). Supports
 * the calls the app makes: put, get, delete, clear, toArray,
 * where(field).equals(v).toArray() / .delete(), where(field).notEqual(v).delete().
 */
export function memoryTable() {
  const rows = new Map()
  const keyOf = (row) => row.id ?? row.key
  const select = (test) => ({
    toArray: async () => [...rows.values()].filter(test).map((r) => structuredClone(r)),
    delete: async () => {
      for (const [k, r] of rows) if (test(r)) rows.delete(k)
    },
  })
  return {
    rows,
    put: async (row) => void rows.set(keyOf(row), structuredClone(row)),
    get: async (id) => (rows.has(id) ? structuredClone(rows.get(id)) : undefined),
    delete: async (id) => void rows.delete(id),
    clear: async () => rows.clear(),
    toArray: async () => [...rows.values()].map((r) => structuredClone(r)),
    where: (field) => ({
      equals: (value) => select((r) => r[field] === value),
      notEqual: (value) => select((r) => r[field] !== value),
    }),
  }
}
