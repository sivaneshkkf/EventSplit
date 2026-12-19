import { useQuery } from '@tanstack/react-query'
import { getMyMembership } from '@/services/member.service'
import { useAuth } from './useAuth'
import { queryKeys } from './queryKeys'

export function useMyMembership(eventId) {
  const { user } = useAuth()
  return useQuery({
    queryKey: queryKeys.membership(eventId, user?.id),
    queryFn: () => getMyMembership(eventId, user.id),
    enabled: Boolean(eventId && user?.id),
  })
}
