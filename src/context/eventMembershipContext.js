import { createContext, useContext } from 'react'

/**
 * The signed-in user's membership in the event that is open, loaded by
 * RequireEventMember. The role is for hiding/disabling UI only: the server
 * re-checks every action (spec §4.4).
 */
export const EventMembershipContext = createContext(null)

export function useEventMembership() {
  const membership = useContext(EventMembershipContext)
  if (!membership) throw new Error('useEventMembership must be used inside an event route')
  return membership
}
