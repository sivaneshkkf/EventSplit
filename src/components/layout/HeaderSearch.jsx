import { Search } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'

/**
 * Header search (spec §19): searches your events. Submitting opens the landing
 * page's event list with the query applied; there it filters as you go.
 */
export function HeaderSearch({ className }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const onEventList = location.pathname === '/'
  const [draft, setDraft] = useState('')
  const value = onEventList ? (params.get('q') ?? '') : draft

  function go(q, replace) {
    const next = new URLSearchParams(onEventList ? params : undefined)
    if (q.trim()) next.set('q', q)
    else next.delete('q')
    const search = next.toString()
    navigate(`/${search ? `?${search}` : ''}`, { replace })
  }

  return (
    <form
      role="search"
      className={className}
      onSubmit={(event) => {
        event.preventDefault()
        go(value, onEventList)
        if (!onEventList) setDraft('')
      }}
    >
      <label className="relative block">
        <span className="sr-only">Search your events</span>
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          value={value}
          placeholder="Search your events…"
          onChange={(event) => (onEventList ? go(event.target.value, true) : setDraft(event.target.value))}
          className="block h-10 w-full rounded-lg border border-line bg-canvas pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted/70 focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none"
        />
      </label>
    </form>
  )
}
