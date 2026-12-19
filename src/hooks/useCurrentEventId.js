import { useMatch } from 'react-router'
import { isUuid } from '@/utils/ids'

/** The event id in the current URL (/events/:eventId/...), or null. */
export function useCurrentEventId() {
  const match = useMatch('/events/:eventId/*')
  const eventId = match?.params.eventId
  return isUuid(eventId) ? eventId : null
}
