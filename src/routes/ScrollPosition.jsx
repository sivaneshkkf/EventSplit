import { useEffect, useLayoutEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router'

const openGroup = ({ search }) => new URLSearchParams(search).get('group') ?? ''

/** One scroll position per page; All Events keeps one per tab and open group. Other query changes (search, filters) are the same page. */
function pageKey(location) {
  if (location.pathname !== '/') return location.pathname
  return `/${new URLSearchParams(location.search).get('tab') ?? ''}/${openGroup(location)}`
}

/**
 * Where a page opens: at the top, except going back or forward, and returning
 * to All Events, which reopen where you left them. So a card low in the
 * gallery opens its event at the top, and coming back finds the same card.
 * After creating an event the gallery opens at the top, where that event is,
 * and a group always opens at its top.
 * Changing a search or filter doesn't move the page.
 */
export function ScrollPosition() {
  const location = useLocation()
  const type = useNavigationType()
  const page = pageKey(location)
  const fromTop = Boolean(location.state?.createdEventId || openGroup(location))
  const current = useRef(page)
  const positions = useRef(new Map())

  useEffect(() => {
    const save = () => positions.current.set(current.current, window.scrollY)
    // The browser's own restoring only runs for a reload; in the app it would fight this one.
    const manual = () => (window.history.scrollRestoration = 'manual')
    const auto = () => (window.history.scrollRestoration = 'auto')
    manual()
    window.addEventListener('scroll', save, { passive: true })
    window.addEventListener('pageshow', manual)
    window.addEventListener('pagehide', auto)
    return () => {
      auto()
      window.removeEventListener('scroll', save)
      window.removeEventListener('pageshow', manual)
      window.removeEventListener('pagehide', auto)
    }
  }, [])

  useLayoutEffect(() => {
    if (current.current === page) return
    current.current = page
    const reopen = type === 'POP' || (location.pathname === '/' && !fromTop)
    window.scrollTo(0, reopen ? (positions.current.get(page) ?? 0) : 0)
  }, [page, type, location.pathname, fromTop])

  return <Outlet />
}
