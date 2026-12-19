import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RECEIPT_URL_TTL_SECONDS } from '@/config/constants'
import {
  cancelSettlement,
  confirmSettlement,
  getBalances,
  getProofUrls,
  listAuditLog,
  listSettlements,
  recordSettlement,
  rejectSettlement,
  uploadSettlementProof,
} from '@/services/settlement.service'
import { queryKeys } from './queryKeys'

export function useBalances(eventId) {
  return useQuery({
    queryKey: queryKeys.balances(eventId),
    queryFn: () => getBalances(eventId),
    enabled: Boolean(eventId),
  })
}

export function useSettlements(eventId) {
  return useQuery({
    queryKey: queryKeys.settlements(eventId),
    queryFn: () => listSettlements(eventId),
    enabled: Boolean(eventId),
  })
}

export function useAuditLog(eventId, { enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.auditLog(eventId),
    queryFn: () => listAuditLog(eventId),
    enabled: Boolean(eventId && enabled),
  })
}

export function useProofUrls(paths) {
  const list = (paths ?? []).filter(Boolean)
  return useQuery({
    queryKey: queryKeys.proofUrls(list),
    queryFn: () => getProofUrls(list),
    enabled: list.length > 0,
    staleTime: (RECEIPT_URL_TTL_SECONDS - 60) * 1000,
    refetchInterval: (RECEIPT_URL_TTL_SECONDS - 60) * 1000,
  })
}

/** Payments move balances, the summary, the activity feed and the audit log: all under ['events', ...]. */
function useSettlementMutation(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['events'] }) })
}

/** Records the payment, then uploads the proof if one was picked. A failed proof upload doesn't undo the payment. */
export const useRecordSettlement = (eventId) =>
  useSettlementMutation(async ({ values, idempotencyKey, proofFile = null }) => {
    const settlement = await recordSettlement(eventId, values, { idempotencyKey })
    let proofError = null
    if (proofFile && settlement.status === 'pending' && !settlement.proof_path) {
      try {
        await uploadSettlementProof(eventId, settlement.id, proofFile)
      } catch (error) {
        proofError = error
      }
    }
    return { settlement, proofError }
  })

export const useConfirmSettlement = () => useSettlementMutation((settlementId) => confirmSettlement(settlementId))
export const useRejectSettlement = () =>
  useSettlementMutation(({ settlementId, reason }) => rejectSettlement(settlementId, reason))
export const useCancelSettlement = () =>
  useSettlementMutation(({ settlementId, reason }) => cancelSettlement(settlementId, reason))
export const useAttachProof = (eventId) =>
  useSettlementMutation(({ settlementId, file }) => uploadSettlementProof(eventId, settlementId, file))
