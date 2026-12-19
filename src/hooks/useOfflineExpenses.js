import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { db } from '@/db/indexedDB'
import {
  discardExpenseDraft,
  listExpenseDrafts,
  pruneSyncedDrafts,
  resolveConflict,
  retryExpenseDraft,
  syncExpenseDrafts,
} from '@/features/offline/expenseQueue'
import { createExpense, updateExpense, uploadReceipts } from '@/services/expense.service'
import { useAuth } from './useAuth'
import { isOffline } from './useOnlineStatus'

const CHANGED = 'eventsplit:expense-drafts'
export const notifyDraftsChanged = () => window.dispatchEvent(new Event(CHANGED))

const api = { create: createExpense, upload: uploadReceipts, update: updateExpense }

/**
 * Sends the user's offline expenses whenever the app is online: on start,
 * when the connection returns and when the app comes back to the front
 * (spec §16.1). Mounted once, in the app shell. Returns { pendingCount, syncing, sync }.
 */
export function useOfflineSync() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const queryClient = useQueryClient()
  const [pendingCount, setPendingCount] = useState(0)
  const [syncing, setSyncing] = useState(false)

  const count = useCallback(
    () =>
      (userId ? listExpenseDrafts(db.expenseDrafts, { userId }) : Promise.resolve([]))
        .then((drafts) => drafts.filter((d) => d.status !== 'synced').length)
        .catch(() => 0)
        .then(setPendingCount),
    [userId],
  )

  const sync = useCallback(async () => {
    if (!userId || isOffline()) return null
    setSyncing(true)
    try {
      const result = await syncExpenseDrafts(db.expenseDrafts, userId, api)
      if (result.synced || result.conflicts || result.failed) {
        await queryClient.invalidateQueries({ queryKey: ['events'] })
        notifyDraftsChanged()
      }
      if (result.synced)
        toast.success(
          `${result.synced} ${result.synced === 1 ? 'expense' : 'expenses'} saved offline ${result.synced === 1 ? 'is' : 'are'} now synced.`,
        )
      if (result.conflicts)
        toast.warning(
          `${result.conflicts} offline ${result.conflicts === 1 ? 'expense was' : 'expenses were'} changed on the server meanwhile. Open the expense list to choose which version to keep.`,
        )
      if (result.failed)
        toast.error(
          `${result.failed} offline ${result.failed === 1 ? 'expense was' : 'expenses were'} refused by the server. See why in the expense list.`,
        )
      return result
    } catch {
      return null // IndexedDB unavailable: nothing was queued
    } finally {
      setSyncing(false)
      count()
    }
  }, [userId, queryClient, count])

  useEffect(() => {
    count()
    const start = setTimeout(sync, 0) // first sync right after the app shell mounts
    const onVisible = () => document.visibilityState === 'visible' && sync()
    window.addEventListener('online', sync)
    window.addEventListener(CHANGED, count)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(start)
      window.removeEventListener('online', sync)
      window.removeEventListener(CHANGED, count)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [sync, count])

  return { pendingCount, syncing, sync }
}

/**
 * This user's offline expenses for one event, for the expense list.
 * serverIds: ids in the server's list; synced drafts it already shows are dropped.
 */
export function useExpenseDrafts(eventId, serverIds = null) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const queryClient = useQueryClient()
  const [drafts, setDrafts] = useState([])
  const idsKey = serverIds ? serverIds.join(',') : null

  const load = useCallback(async () => {
    if (!userId || !eventId) return []
    try {
      const rows = await listExpenseDrafts(db.expenseDrafts, { userId, eventId })
      if (idsKey !== null && (await pruneSyncedDrafts(db.expenseDrafts, rows, idsKey.split(',')))) {
        return listExpenseDrafts(db.expenseDrafts, { userId, eventId })
      }
      return rows
    } catch {
      return []
    }
  }, [userId, eventId, idsKey])
  const refresh = useCallback(() => load().then(setDrafts), [load])

  useEffect(() => {
    refresh()
    window.addEventListener(CHANGED, refresh)
    return () => window.removeEventListener(CHANGED, refresh)
  }, [refresh])

  const after = async () => {
    notifyDraftsChanged()
    await queryClient.invalidateQueries({ queryKey: ['events'] })
  }

  return {
    drafts,
    refresh,
    discard: async (id) => {
      await discardExpenseDraft(db.expenseDrafts, id)
      notifyDraftsChanged()
    },
    retry: async (id) => {
      await retryExpenseDraft(db.expenseDrafts, id)
      notifyDraftsChanged()
      if (!isOffline() && userId) {
        await syncExpenseDrafts(db.expenseDrafts, userId, api)
        await after()
      }
    },
    resolve: async (id, choice) => {
      const result = await resolveConflict(db.expenseDrafts, id, choice, api)
      await after()
      return result
    },
  }
}
