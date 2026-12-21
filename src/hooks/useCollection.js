import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { db } from '@/db/indexedDB'
import { discardDraft, listDrafts, queueDraft, retryDraft, syncDrafts } from '@/features/collection/offlineQueue'
import {
  getCollection,
  getFundLedger,
  getMemberHistory,
  listCollectionPayments,
  recordAdjustment,
  recordBulkCollection,
  recordCollectionPayment,
  recordRefund,
  reverseCollectionPayment,
  setCollectionStatus,
  setupCollection,
  updateContribution,
  uploadCollectionReceipt,
} from '@/services/collection.service'
import { isNetworkError } from '@/utils/errors'
import { queryKeys } from './queryKeys'

export function useCollection(eventId) {
  return useQuery({
    queryKey: queryKeys.collection(eventId),
    queryFn: () => getCollection(eventId),
    enabled: Boolean(eventId),
  })
}

export function useMemberHistory(eventId, memberId, { enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.collectionHistory(eventId, memberId),
    queryFn: () => getMemberHistory(memberId),
    enabled: Boolean(eventId && memberId && enabled),
  })
}

/** Every collection payment, newest first (managers: all; others: their own). */
export function useCollectionPayments(eventId) {
  return useQuery({
    queryKey: queryKeys.collectionPayments(eventId),
    queryFn: () => listCollectionPayments(eventId),
    enabled: Boolean(eventId),
  })
}

export function useFundLedger(eventId, { enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.fundLedger(eventId),
    queryFn: () => getFundLedger(eventId),
    enabled: Boolean(eventId && enabled),
  })
}

/** Fund changes move balances, reports, the dashboard and the activity feed: refresh everything under ['events']. */
function useFundMutation(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['events'] }) })
}

export const useSetupCollection = (eventId) => useFundMutation((settings) => setupCollection(eventId, settings))
export const useUpdateContribution = () =>
  useFundMutation(({ memberId, expectedAmount }) => updateContribution(memberId, expectedAmount))
export const useSetCollectionStatus = (eventId) => useFundMutation((status) => setCollectionStatus(eventId, status))
export const useReversePayment = () =>
  useFundMutation(({ paymentId, reason }) => reverseCollectionPayment(paymentId, reason))
export const useRecordRefund = (eventId) =>
  useFundMutation(({ values, idempotencyKey }) => recordRefund(eventId, values, { idempotencyKey }))
export const useRecordAdjustment = (eventId) =>
  useFundMutation(({ values, idempotencyKey }) => recordAdjustment(eventId, values, { idempotencyKey }))
export const useBulkCollection = (eventId) => useFundMutation((args) => recordBulkCollection(eventId, args))
export const useAttachCollectionReceipt = (eventId) =>
  useFundMutation(({ paymentId, file }) => uploadCollectionReceipt(eventId, paymentId, file))

/**
 * Records a payment. Offline (or when the request can't reach the server) it
 * is saved as a draft instead and reported as { queued: true }: the caller
 * must say it is waiting to sync, never that it was received.
 */
export function useRecordCollectionPayment(eventId, { onQueued } = {}) {
  const queryClient = useQueryClient()
  return useMutation({
    networkMode: 'always', // offline it saves a draft instead of waiting
    mutationFn: async ({ values, idempotencyKey, receiptFile = null }) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await queueDraft(db.collectionDrafts, eventId, values)
        return { queued: true }
      }
      try {
        const payment = await recordCollectionPayment(eventId, values, { idempotencyKey })
        let receiptError = null
        if (receiptFile && !payment.receipt_path) {
          try {
            await uploadCollectionReceipt(eventId, payment.id, receiptFile)
          } catch (error) {
            receiptError = error
          }
        }
        return { queued: false, payment, receiptError }
      } catch (error) {
        if (!isNetworkError(error)) throw error
        // Same key, so if the first attempt did reach the server the sync returns that payment.
        await db.collectionDrafts.put({
          id: idempotencyKey,
          eventId,
          values,
          createdAt: new Date().toISOString(),
          status: 'pending',
          error: null,
        })
        return { queued: true }
      }
    },
    onSuccess: (result) => {
      if (result.queued) onQueued?.()
      else queryClient.invalidateQueries({ queryKey: ['events'] })
    },
  })
}

/**
 * Drafts waiting to sync for this event, synced automatically when the
 * browser comes back online. { drafts, syncing, sync, discard, retry, refresh }.
 */
export function useCollectionDrafts(eventId) {
  const queryClient = useQueryClient()
  const [drafts, setDrafts] = useState([])
  const [syncing, setSyncing] = useState(false)

  const refresh = useCallback(async () => {
    if (!eventId) return
    try {
      setDrafts(await listDrafts(db.collectionDrafts, eventId))
    } catch {
      setDrafts([]) // IndexedDB unavailable (private mode): nothing can be queued either
    }
  }, [eventId])

  const sync = useCallback(async () => {
    if (!eventId || (typeof navigator !== 'undefined' && navigator.onLine === false)) return null
    setSyncing(true)
    try {
      const result = await syncDrafts(db.collectionDrafts, eventId, (values, opts) =>
        recordCollectionPayment(eventId, values, opts),
      )
      if (result.synced) queryClient.invalidateQueries({ queryKey: ['events'] })
      return result
    } catch {
      return null // IndexedDB unavailable: there is nothing queued to send
    } finally {
      setSyncing(false)
      await refresh()
    }
  }, [eventId, queryClient, refresh])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await refresh()
      if (!cancelled) await sync()
    })()
    const onOnline = () => sync()
    window.addEventListener('online', onOnline)
    return () => {
      cancelled = true
      window.removeEventListener('online', onOnline)
    }
  }, [refresh, sync])

  return {
    drafts,
    syncing,
    sync,
    refresh,
    discard: async (id) => {
      await discardDraft(db.collectionDrafts, id)
      await refresh()
    },
    retry: async (id) => {
      await retryDraft(db.collectionDrafts, id)
      await sync()
    },
  }
}
