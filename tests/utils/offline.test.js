import { QueryClient } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  discardExpenseDraft,
  listExpenseDrafts,
  matchesServer,
  pruneSyncedDrafts,
  queueExpense,
  resolveConflict,
  retryExpenseDraft,
  syncExpenseDrafts,
} from '@/features/offline/expenseQueue'
import { captureInstallPrompt, useInstallPrompt } from '@/features/offline/installPrompt'
import {
  clearPersistedQueries,
  MAX_AGE_MS,
  persistQueries,
  restoreQueries,
  shouldPersist,
} from '@/features/offline/queryPersistence'
import { memoryTable } from '../memoryDb'

const VALUES = { title: 'Dinner', amount: '900', expenseDate: '2027-01-10', categoryId: 'c1' }
const serverExpense = (extra) => ({
  id: 'x1',
  title: 'Dinner',
  amount: 900,
  expense_date: '2027-01-10',
  status: 'approved',
  version: 1,
  ...extra,
})

describe('offline expense queue (spec §16.1)', () => {
  let store
  let api
  beforeEach(() => {
    store = memoryTable()
    api = { create: vi.fn(), upload: vi.fn().mockResolvedValue({ failed: [] }), update: vi.fn() }
  })

  it('saves the expense as PENDING_SYNC under its client id', async () => {
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x1', values: VALUES })
    const [draft] = await listExpenseDrafts(store, { userId: 'u1', eventId: 'e1' })
    expect(draft).toMatchObject({ id: 'x1', status: 'pending_sync', values: VALUES })
    expect(await listExpenseDrafts(store, { userId: 'u2' })).toEqual([])
  })

  it('on reconnection sends it with the same id, stores the result and marks it SYNCED', async () => {
    api.create.mockResolvedValue(serverExpense())
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x1', values: VALUES })
    const result = await syncExpenseDrafts(store, 'u1', api)
    expect(api.create).toHaveBeenCalledWith('e1', VALUES, { expenseId: 'x1' })
    expect(result).toMatchObject({ synced: 1, failed: 0, conflicts: 0, offline: false })
    const [draft] = await listExpenseDrafts(store, { userId: 'u1' })
    expect(draft.status).toBe('synced')
    expect(draft.server).toMatchObject({ id: 'x1', status: 'approved', version: 1 })
  })

  it('never sends a draft twice when two syncs overlap', async () => {
    let finish
    api.create.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x1', values: VALUES })
    const first = syncExpenseDrafts(store, 'u1', api)
    const second = syncExpenseDrafts(store, 'u1', api)
    finish(serverExpense())
    expect(await first).toBe(await second)
    expect(api.create).toHaveBeenCalledTimes(1)
    await syncExpenseDrafts(store, 'u1', api) // already synced: nothing more is sent
    expect(api.create).toHaveBeenCalledTimes(1)
  })

  it('treats the server returning the earlier attempt as the same expense, not a duplicate', async () => {
    // The first attempt reached the server, the answer was lost; create_expense returns that row for the same id.
    api.create.mockResolvedValue(serverExpense({ amount: '900.00' }))
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x1', values: VALUES })
    expect((await syncExpenseDrafts(store, 'u1', api)).synced).toBe(1)
  })

  it('stops while the connection is still down and keeps the draft', async () => {
    api.create.mockRejectedValue(new TypeError('Failed to fetch'))
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x1', values: VALUES })
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x2', values: VALUES })
    expect(await syncExpenseDrafts(store, 'u1', api)).toMatchObject({ offline: true, synced: 0 })
    expect(api.create).toHaveBeenCalledTimes(1)
    expect((await listExpenseDrafts(store, { userId: 'u1' })).every((d) => d.status === 'pending_sync')).toBe(true)
  })

  it('keeps a refused draft with the reason, and can try it again', async () => {
    api.create.mockRejectedValueOnce({ message: 'Every participant must be part of this event', code: 'P0001' })
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x1', values: VALUES })
    expect((await syncExpenseDrafts(store, 'u1', api)).failed).toBe(1)
    expect((await store.get('x1')).error).toBe('Every participant must be part of this event')
    await retryExpenseDraft(store, 'x1')
    api.create.mockResolvedValue(serverExpense())
    expect((await syncExpenseDrafts(store, 'u1', api)).synced).toBe(1)
  })

  it('flags a conflict when the server copy changed, and never overwrites it silently', async () => {
    api.create.mockResolvedValue(serverExpense({ title: 'Dinner at the lake', amount: 1200, version: 2 }))
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x1', values: VALUES })
    expect((await syncExpenseDrafts(store, 'u1', api)).conflicts).toBe(1)
    const draft = await store.get('x1')
    expect(draft.status).toBe('conflict')
    expect(draft.server).toMatchObject({ title: 'Dinner at the lake', amount: '1200', version: 2 })
    expect(api.update).not.toHaveBeenCalled()
  })

  it('resolves a conflict by keeping the server, or saving mine against the version shown', async () => {
    api.create.mockResolvedValue(serverExpense({ amount: 1200, version: 2 }))
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x1', values: VALUES })
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x2', values: VALUES })
    await syncExpenseDrafts(store, 'u1', api)

    await resolveConflict(store, 'x1', 'server', api)
    expect((await store.get('x1')).status).toBe('synced')
    expect(api.update).not.toHaveBeenCalled()

    api.update.mockResolvedValue(serverExpense({ id: 'x2', version: 3 }))
    await resolveConflict(store, 'x2', 'mine', api)
    expect(api.update).toHaveBeenCalledWith('x2', 2, VALUES)
    expect((await store.get('x2')).server.version).toBe(3)
  })

  it('leaves the conflict in place when the server moved on again', async () => {
    api.create.mockResolvedValue(serverExpense({ version: 2 }))
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x1', values: VALUES })
    await syncExpenseDrafts(store, 'u1', api)
    api.update.mockRejectedValue({ message: 'This expense was changed by someone else', code: 'P0001' })
    await expect(resolveConflict(store, 'x1', 'mine', api)).rejects.toMatchObject({ code: 'P0001' })
    expect((await store.get('x1')).status).toBe('conflict')
  })

  it('uploads receipts kept on the device after the expense is created', async () => {
    api.create.mockResolvedValue(serverExpense())
    const file = new File(['%PDF'], 'bill.pdf', { type: 'application/pdf' })
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x1', values: VALUES, files: [file] })
    await syncExpenseDrafts(store, 'u1', api)
    const [eventId, expenseId, files] = api.upload.mock.calls[0]
    expect([eventId, expenseId, files[0].name]).toEqual(['e1', 'x1', 'bill.pdf'])
    const draft = await store.get('x1')
    expect(draft).toMatchObject({ status: 'synced', error: null, receipts: [] })
  })

  it('keeps receipts that failed to upload, with the expense synced', async () => {
    api.create.mockResolvedValue(serverExpense())
    api.upload.mockResolvedValue({ failed: [{}] })
    const file = new File(['x'], 'bill.png', { type: 'image/png' })
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x1', values: VALUES, files: [file] })
    expect((await syncExpenseDrafts(store, 'u1', api)).receiptFailures).toBe(1)
    expect(await store.get('x1')).toMatchObject({ status: 'synced', error: "1 receipt didn't upload" })
  })

  it('drops synced drafts once the server list has them, and can discard any', async () => {
    api.create.mockResolvedValue(serverExpense())
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x1', values: VALUES })
    await queueExpense(store, { eventId: 'e1', userId: 'u1', expenseId: 'x2', values: VALUES })
    await syncExpenseDrafts(store, 'u1', {
      ...api,
      create: vi.fn().mockResolvedValueOnce(serverExpense()).mockRejectedValue(new TypeError('Failed to fetch')),
    })
    const drafts = await listExpenseDrafts(store, { userId: 'u1' })
    expect(await pruneSyncedDrafts(store, drafts, ['x1', 'x2'])).toBe(1) // x2 is still pending
    await discardExpenseDraft(store, 'x2')
    expect(await listExpenseDrafts(store, { userId: 'u1' })).toEqual([])
  })

  it('compares what the server kept with what was sent', () => {
    expect(matchesServer(VALUES, serverExpense())).toBe(true)
    expect(matchesServer(VALUES, serverExpense({ amount: 900.01 }))).toBe(false)
    expect(matchesServer(VALUES, serverExpense({ version: 2 }))).toBe(false)
    expect(matchesServer(VALUES, serverExpense({ expense_date: '2027-01-11' }))).toBe(false)
  })
})

describe('offline data on the device', () => {
  it('keeps only the reads the app needs offline', () => {
    expect(shouldPersist(['events', 'roster', 'e1'])).toBe(true)
    expect(shouldPersist(['membership', 'e1', 'u1'])).toBe(true)
    expect(shouldPersist(['categories'])).toBe(true)
    expect(shouldPersist(['receipts', ['a']])).toBe(false) // signed links expire
    expect(shouldPersist(['events', 'audit', 'e1'])).toBe(false)
  })

  it('saves loaded queries for the user and restores them without replacing fresher data', async () => {
    const store = memoryTable()
    const client = new QueryClient()
    const stop = persistQueries(client, store, 'u1')
    await client.fetchQuery({ queryKey: ['events', 'roster', 'e1'], queryFn: async () => [{ id: 'm1' }] })
    await client.fetchQuery({ queryKey: ['receipts', ['a']], queryFn: async () => ({ a: 'url' }) })
    stop()
    await vi.waitFor(async () =>
      expect((await store.toArray()).map((r) => r.queryKey)).toEqual([['events', 'roster', 'e1']]),
    )

    const fresh = new QueryClient()
    expect(await restoreQueries(fresh, store, 'u1')).toBe(1)
    expect(fresh.getQueryData(['events', 'roster', 'e1'])).toEqual([{ id: 'm1' }])
    expect(await restoreQueries(new QueryClient(), store, 'someone-else')).toBe(0)

    const busy = new QueryClient()
    busy.setQueryData(['events', 'roster', 'e1'], [{ id: 'newer' }])
    await restoreQueries(busy, store, 'u1')
    expect(busy.getQueryData(['events', 'roster', 'e1'])).toEqual([{ id: 'newer' }])

    const later = Date.now() + MAX_AGE_MS + 1
    expect(await restoreQueries(new QueryClient(), store, 'u1', later)).toBe(0)
    await clearPersistedQueries(store)
    expect(await store.toArray()).toEqual([])
  })
})

describe('install prompt (spec §16)', () => {
  it('offers to install once the browser allows it, and reports the choice', async () => {
    captureInstallPrompt()
    const { result } = renderHook(() => useInstallPrompt())
    expect(result.current.state).toBe('unavailable')
    const event = new Event('beforeinstallprompt')
    event.prompt = vi.fn().mockResolvedValue(undefined)
    event.userChoice = Promise.resolve({ outcome: 'accepted' })
    act(() => window.dispatchEvent(event))
    expect(result.current.state).toBe('available')
    let outcome
    await act(async () => {
      outcome = await result.current.install()
    })
    expect(event.prompt).toHaveBeenCalled()
    expect(outcome).toBe('accepted')
    act(() => window.dispatchEvent(new Event('appinstalled')))
    expect(result.current.state).toBe('installed')
  })
})
