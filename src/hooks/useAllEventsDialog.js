import { useLocation, useNavigate, useSearchParams } from 'react-router'

export const ALL_EVENTS_PARAM = 'all-events'

/**
 * Open state of the All Events popup, kept in the URL (`?all-events=1`) so
 * the phone's back button closes it instead of leaving the event. Opening
 * adds a history entry; closing goes back over it (or, when the page was
 * opened with the popup already in the URL, just removes the parameter).
 * Opening an event from the popup replaces that entry, so back returns to
 * the page the popup was opened from.
 */
export function useAllEventsDialog() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const open = params.has(ALL_EVENTS_PARAM)

  function show() {
    if (open) return
    const next = new URLSearchParams(params)
    next.set(ALL_EVENTS_PARAM, '1')
    navigate({ pathname: location.pathname, search: `?${next}` }, { state: { allEventsPushed: true } })
  }

  function close() {
    if (!open) return
    if (location.state?.allEventsPushed) {
      navigate(-1)
      return
    }
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete(ALL_EVENTS_PARAM)
        return next
      },
      { replace: true },
    )
  }

  return { open, show, close }
}
