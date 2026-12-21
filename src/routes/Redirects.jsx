import { Navigate, useLocation, useParams } from 'react-router'
import { eventPath } from '@/config/navigation'

/** Redirects to `to`, keeping the query string and hash (old /dashboard and /events links). */
export function RedirectKeepingQuery({ to }) {
  const { search, hash } = useLocation()
  return <Navigate to={{ pathname: to, search, hash }} replace />
}

/**
 * Redirects an old or bare event path to a workspace section of the same
 * event. `section` may carry its own query string ("split?view=fund"); the
 * old link's query is kept on top of it.
 */
export function EventSectionRedirect({ section = 'overview' }) {
  const { eventId } = useParams()
  const { search, hash } = useLocation()
  const [path, query = ''] = section.split('?')
  const params = new URLSearchParams(query)
  new URLSearchParams(search).forEach((value, key) => params.set(key, value))
  const merged = params.toString()
  return <Navigate to={{ pathname: eventPath(eventId, path), search: merged ? `?${merged}` : '', hash }} replace />
}
