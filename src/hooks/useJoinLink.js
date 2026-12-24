import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import {
  approveJoinRequests,
  cancelJoinRequest,
  createEventJoinLink,
  disableEventJoinLink,
  getEventJoinLink,
  getJoinLink,
  listJoinRequests,
  rejectJoinRequest,
  requestToJoin,
} from '@/services/join.service'
import { queryKeys } from './queryKeys'
import { useAuth } from './useAuth'

/** How often the guest's page looks for the answer, and the managers' page for new requests. */
const ANSWER_MS = 10_000
const REQUESTS_MS = 30_000

// ---- the organizer and admins

export function useEventJoinLink(eventId, { enabled = true } = {}) {
  return useQuery({ queryKey: queryKeys.joinLink(eventId), queryFn: () => getEventJoinLink(eventId), enabled })
}

export function useCreateEventJoinLink(eventId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => createEventJoinLink(eventId),
    onSuccess: (link) => {
      queryClient.setQueryData(queryKeys.joinLink(eventId), link)
      queryClient.invalidateQueries({ queryKey: queryKeys.eventActivity(eventId) })
    },
  })
}

export function useDisableEventJoinLink(eventId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => disableEventJoinLink(eventId),
    onSuccess: () => queryClient.setQueryData(queryKeys.joinLink(eventId), null),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['events'] }),
  })
}

export function useJoinRequests(eventId, { enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.joinRequests(eventId),
    queryFn: () => listJoinRequests(eventId),
    enabled,
    refetchInterval: REQUESTS_MS,
  })
}

/** Someone joining changes the roster, counts and activity; refresh after a failure too, as it may be out of date. */
function useAnswer(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn, onSettled: () => queryClient.invalidateQueries({ queryKey: ['events'] }) })
}

export const useApproveJoinRequests = (eventId) => useAnswer((requestIds) => approveJoinRequests(eventId, requestIds))
export const useRejectJoinRequest = () => useAnswer((requestId) => rejectJoinRequest(requestId))

// ---- the person who opened the link

/**
 * What the shared link is for, and your request. While you wait for the answer
 * it checks every few seconds; once you're in, your events are loaded again.
 */
export function useJoinLink(token, { enabled = true } = {}) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: [...queryKeys.joinPage(token), user?.id],
    queryFn: () => getJoinLink(token),
    enabled: Boolean(enabled && token && user?.id),
    staleTime: 0,
    refetchInterval: ({ state }) =>
      state.data?.request?.status === 'pending' && !state.data.already_member ? ANSWER_MS : false,
  })
  const joined = query.data?.already_member === true
  useEffect(() => {
    if (!joined) return
    queryClient.invalidateQueries({ queryKey: ['events'] })
    queryClient.invalidateQueries({ queryKey: ['membership'] })
  }, [joined, queryClient])
  return query
}

function useJoinPageMutation(token, mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.joinPage(token) }),
  })
}

export const useRequestToJoin = (token) => useJoinPageMutation(token, (memberId) => requestToJoin(token, memberId))
export const useCancelJoinRequest = (token) => useJoinPageMutation(token, (requestId) => cancelJoinRequest(requestId))
