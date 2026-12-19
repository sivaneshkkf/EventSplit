import { Navigate, useLocation, useParams } from 'react-router'
import { eventPath } from '@/config/navigation'

/** Redirects to `to`, keeping the query string and hash (old /dashboard and /events links). */
export function RedirectKeepingQuery({ to }) {
  const { search, hash } = useLocation()
  return <Navigate to={{ pathname: to, search, hash }} replace />
}

/** Redirects an old or bare event path to a workspace section of the same event. */
export function EventSectionRedirect({ section = 'dashboard' }) {
  const { eventId } = useParams()
  const { search, hash } = useLocation()
  return <Navigate to={{ pathname: eventPath(eventId, section), search, hash }} replace />
}
