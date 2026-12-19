import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { db } from '@/db/indexedDB'
import { clearPersistedQueries, persistQueries, restoreQueries } from '@/features/offline/queryPersistence'
import { useAuth } from '@/hooks/useAuth'

/**
 * Keeps the signed-in user's last data on the device so the app opens
 * offline (see queryPersistence.js), and deletes it on sign-out. Renders nothing.
 */
export function OfflineCache() {
  const { status, user } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  const hadUser = useRef(false)

  useEffect(() => {
    if (!userId) return undefined
    hadUser.current = true
    let unsubscribe = () => {}
    let cancelled = false
    ;(async () => {
      try {
        // Another account's copy never stays on the device.
        await db.queryCache.where('userId').notEqual(userId).delete()
        await restoreQueries(queryClient, db.queryCache, userId)
      } catch {
        // IndexedDB unavailable (private mode): the app works online only.
      }
      if (!cancelled) unsubscribe = persistQueries(queryClient, db.queryCache, userId)
    })()
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [userId, queryClient])

  useEffect(() => {
    if (status === 'unauthenticated' && hadUser.current) {
      hadUser.current = false
      clearPersistedQueries(db.queryCache).catch(() => {})
    }
  }, [status])

  return null
}
