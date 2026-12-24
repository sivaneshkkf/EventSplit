import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  acceptInvitation,
  addMembers,
  changeMemberRole,
  createInvitation,
  getInvitation,
  leaveEvent,
  listMembers,
  removeMember,
  setEventChildRate,
  setMemberChild,
  revokeInvitation,
  transferOwnership,
  updateMember,
} from '@/services/member.service'
import { useAuth } from './useAuth'
import { queryKeys } from './queryKeys'

export function useRoster(eventId) {
  return useQuery({
    queryKey: queryKeys.roster(eventId),
    queryFn: () => listMembers(eventId),
    enabled: Boolean(eventId),
  })
}

/**
 * Member changes touch the roster, member counts, the activity feed and
 * possibly your own role, so refetch all of those.
 */
function useInvalidateMembers(eventId) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['events'] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.eventMemberships(eventId) }),
    ])
}

function useMemberMutation(eventId, mutationFn) {
  const invalidate = useInvalidateMembers(eventId)
  return useMutation({ mutationFn, onSuccess: () => invalidate() })
}

/** Adds people; with `inviteFirst`, also creates an invite link for the first one. */
export function useAddMembers(eventId) {
  return useMemberMutation(eventId, async ({ people, inviteFirst = false }) => {
    const members = await addMembers(eventId, people)
    let invitation = null
    let invitationError = null
    if (inviteFirst && members[0]) {
      try {
        invitation = await createInvitation(members[0].id)
      } catch (error) {
        invitationError = error
      }
    }
    return { members, invitation, invitationError }
  })
}

/** Saves someone's details (`values`) and whether they're a child (`child`: { isChild, childRate }), whichever is given. */
export function useUpdateMember(eventId) {
  const invalidate = useInvalidateMembers(eventId)
  return useMutation({
    mutationFn: async ({ memberId, values, child }) => {
      if (values) await updateMember(memberId, values)
      if (child) await setMemberChild(memberId, child)
    },
    onSuccess: () => invalidate(),
    // The details may be saved even when the second step fails.
    onError: () => {
      invalidate()
    },
  })
}
export const useSetEventChildRate = (eventId) => useMemberMutation(eventId, (rate) => setEventChildRate(eventId, rate))
export const useRemoveMember = (eventId) => useMemberMutation(eventId, (memberId) => removeMember(memberId))
export const useChangeMemberRole = (eventId) =>
  useMemberMutation(eventId, ({ memberId, role }) => changeMemberRole(memberId, role))
// Wrapped so only the id reaches the service (TanStack Query passes a context as a second argument).
export const useTransferOwnership = (eventId) => useMemberMutation(eventId, (memberId) => transferOwnership(memberId))
export const useCreateInvitation = (eventId) => useMemberMutation(eventId, (memberId) => createInvitation(memberId))
export const useRevokeInvitation = (eventId) =>
  useMemberMutation(eventId, (invitationId) => revokeInvitation(invitationId))

/** After leaving, the event's pages are no longer yours: navigate away first, then call `forget()`. */
export function useLeaveEvent(eventId) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: () => leaveEvent(eventId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['events', 'mine'] }),
  })
  const forget = () => queryClient.removeQueries({ queryKey: queryKeys.eventMemberships(eventId) })
  return Object.assign(mutation, { forget })
}

export function useInvitation(token, { enabled = true } = {}) {
  const { user } = useAuth()
  return useQuery({
    queryKey: [...queryKeys.invitation(token), user?.id],
    queryFn: () => getInvitation(token),
    enabled: Boolean(enabled && token && user?.id),
    staleTime: 0,
  })
}

export function useAcceptInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (token) => acceptInvitation(token),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['events'] }),
        queryClient.invalidateQueries({ queryKey: ['membership'] }),
        queryClient.invalidateQueries({ queryKey: ['invitation'] }),
      ]),
  })
}
