import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/services/notification.service'
import { useAuth } from './useAuth'
import { queryKeys } from './queryKeys'

/** New notifications show up within a minute, and when the app comes back to the front. */
const REFRESH_MS = 60_000

export function useNotifications() {
  const { user } = useAuth()
  return useQuery({
    queryKey: queryKeys.notifications(user?.id),
    queryFn: () => listNotifications(),
    enabled: Boolean(user?.id),
    refetchInterval: REFRESH_MS,
  })
}

export function useUnreadCount() {
  const { user } = useAuth()
  return useQuery({
    queryKey: queryKeys.unreadNotifications(user?.id),
    queryFn: countUnreadNotifications,
    enabled: Boolean(user?.id),
    refetchInterval: REFRESH_MS,
  })
}

/**
 * Marks one (`id`) or all (`id` omitted) as read. The list and the count
 * change at once and roll back if the server refuses.
 */
export function useMarkNotificationsRead() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const listKey = queryKeys.notifications(user?.id)
  const countKey = queryKeys.unreadNotifications(user?.id)
  return useMutation({
    mutationFn: (id) => (id ? markNotificationRead(id) : markAllNotificationsRead(user.id)),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.allNotifications(user?.id) })
      const previous = { list: queryClient.getQueryData(listKey), count: queryClient.getQueryData(countKey) }
      const wasUnread = previous.list?.some((n) => n.id === id && !n.is_read)
      queryClient.setQueryData(listKey, (list) => list?.map((n) => (!id || n.id === id ? { ...n, is_read: true } : n)))
      queryClient.setQueryData(countKey, (count) => (id ? Math.max(0, (count ?? 0) - (wasUnread ? 1 : 0)) : 0))
      return previous
    },
    onError: (_error, _id, previous) => {
      queryClient.setQueryData(listKey, previous?.list)
      queryClient.setQueryData(countKey, previous?.count)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.allNotifications(user?.id) }),
  })
}
