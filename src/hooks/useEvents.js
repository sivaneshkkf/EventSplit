import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createEvent,
  deleteEvent,
  getCoverUrls,
  getEvent,
  getEventSummary,
  listEventActivity,
  listEventMembers,
  listMyEvents,
  removeEventCover,
  setEventCover,
  updateEventDetails,
  updateEventStatus,
} from '@/services/event.service'
import { useAuth } from './useAuth'
import { queryKeys } from './queryKeys'

/** Signed cover URLs last an hour; refresh them well before that. */
const COVER_URL_STALE_MS = 45 * 60 * 1000

export function useMyEvents() {
  const { user } = useAuth()
  return useQuery({
    queryKey: queryKeys.myEvents(user?.id),
    queryFn: listMyEvents,
    enabled: Boolean(user?.id),
  })
}

export function useEvent(eventId) {
  return useQuery({
    queryKey: queryKeys.event(eventId),
    queryFn: () => getEvent(eventId),
    enabled: Boolean(eventId),
  })
}

export function useEventSummary(eventId) {
  return useQuery({
    queryKey: queryKeys.eventSummary(eventId),
    queryFn: () => getEventSummary(eventId),
    enabled: Boolean(eventId),
  })
}

export function useEventMembers(eventId) {
  return useQuery({
    queryKey: queryKeys.eventMembers(eventId),
    queryFn: () => listEventMembers(eventId),
    enabled: Boolean(eventId),
  })
}

export function useEventActivity(eventId, { limit = 50 } = {}) {
  return useQuery({
    queryKey: [...queryKeys.eventActivity(eventId), limit],
    queryFn: () => listEventActivity(eventId, { limit }),
    enabled: Boolean(eventId),
  })
}

/** { [path]: signedUrl } for the given cover paths. */
export function useCoverUrls(paths) {
  const list = [...new Set((paths ?? []).filter(Boolean))]
  return useQuery({
    queryKey: queryKeys.coverUrls(list),
    queryFn: () => getCoverUrls(list),
    enabled: list.length > 0,
    staleTime: COVER_URL_STALE_MS,
  })
}

/** Refetch everything that shows an event after it changes. */
function useInvalidateEvent() {
  const queryClient = useQueryClient()
  return (eventId) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['events'] }),
      eventId ? queryClient.invalidateQueries({ queryKey: queryKeys.eventMemberships(eventId) }) : null,
    ])
}

export function useCreateEvent() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateEvent()
  return useMutation({
    mutationFn: async ({ values, requestId, status, coverFile }) => {
      const event = await createEvent(values, { requestId, status })
      // The cover needs the event (and the organizer membership) to exist
      // first. If only the upload fails, the event still stands.
      let coverError = null
      if (coverFile) {
        try {
          await setEventCover(event.id, coverFile)
        } catch (error) {
          coverError = error
        }
      }
      return { event, coverError }
    },
    onSuccess: ({ event }, { values }) =>
      Promise.all([
        invalidate(event.id),
        // People added by hand may have been saved for next time.
        values.people?.some((person) => person.save)
          ? queryClient.invalidateQueries({ queryKey: ['directory'] })
          : null,
      ]),
  })
}

export function useUpdateEvent(eventId) {
  const invalidate = useInvalidateEvent()
  return useMutation({
    mutationFn: (values) => updateEventDetails(eventId, values),
    onSuccess: () => invalidate(eventId),
  })
}

export function useUpdateEventStatus(eventId) {
  const invalidate = useInvalidateEvent()
  return useMutation({
    mutationFn: (status) => updateEventStatus(eventId, status),
    onSuccess: () => invalidate(eventId),
  })
}

export function useSetEventCover(eventId) {
  const invalidate = useInvalidateEvent()
  return useMutation({
    mutationFn: ({ file, previousPath }) => setEventCover(eventId, file, previousPath),
    onSuccess: () => invalidate(eventId),
  })
}

export function useRemoveEventCover(eventId) {
  const invalidate = useInvalidateEvent()
  return useMutation({
    mutationFn: (path) => removeEventCover(eventId, path),
    onSuccess: () => invalidate(eventId),
  })
}

/**
 * After a delete, call `forget()` once you have navigated away: it drops the
 * deleted event's cached queries. (Dropping them while the event's pages are
 * still mounted would make them refetch and bounce to /unauthorized.)
 */
export function useDeleteEvent(eventId) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: ({ confirmName, coverPath }) => deleteEvent(eventId, confirmName, coverPath),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['events', 'mine'] }),
  })
  const forget = () => {
    queryClient.removeQueries({ queryKey: queryKeys.eventMemberships(eventId) })
    for (const key of [queryKeys.event, queryKeys.eventSummary, queryKeys.eventMembers, queryKeys.eventActivity]) {
      queryClient.removeQueries({ queryKey: key(eventId) })
    }
  }
  return Object.assign(mutation, { forget })
}
