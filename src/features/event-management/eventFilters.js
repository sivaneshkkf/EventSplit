import { eventTypeLabel } from '@/config/constants'
import { todayISO } from '@/utils/dates'

/**
 * Search, filters and sorting for the event list (spec §5.3). A person's
 * events fit comfortably in one request, so this runs in the browser and
 * every change is instant. Pure functions, so they are easy to test.
 */

export const DATE_FILTERS = [
  { value: 'all', label: 'Any date' },
  { value: 'upcoming', label: 'Not started yet' },
  { value: 'ongoing', label: 'Happening now' },
  { value: 'past', label: 'Finished' },
  { value: 'this_month', label: 'This month' },
]

export const SORT_OPTIONS = [
  { value: 'created_desc', label: 'Recently created' },
  { value: 'start_desc', label: 'Event date (latest first)' },
  { value: 'start_asc', label: 'Event date (earliest first)' },
  { value: 'name', label: 'Name (A–Z)' },
]

/** The landing page's status filter. Other statuses (draft, cancelled, archived) show under "All". */
export const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
]

export const DEFAULT_FILTERS = { q: '', type: '', status: '', date: 'all', sort: 'created_desc' }

function lastDay(event) {
  return event.end_date || event.start_date
}

function monthBounds(today) {
  const [y, m] = today.split('-').map(Number)
  const first = `${y}-${String(m).padStart(2, '0')}-01`
  const last = new Date(y, m, 0).getDate()
  return [first, `${y}-${String(m).padStart(2, '0')}-${String(last).padStart(2, '0')}`]
}

export function matchesDate(event, date, today = todayISO()) {
  switch (date) {
    case 'upcoming':
      return event.start_date > today
    case 'ongoing':
      return event.start_date <= today && lastDay(event) >= today
    case 'past':
      return lastDay(event) < today
    case 'this_month': {
      const [first, last] = monthBounds(today)
      return event.start_date <= last && lastDay(event) >= first
    }
    default:
      return true
  }
}

export function matchesSearch(event, q) {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  return [event.name, event.location, event.description, eventTypeLabel(event.event_type)]
    .filter(Boolean)
    .some((text) => text.toLowerCase().includes(needle))
}

const COMPARATORS = {
  start_desc: (a, b) => b.start_date.localeCompare(a.start_date) || b.created_at.localeCompare(a.created_at),
  start_asc: (a, b) => a.start_date.localeCompare(b.start_date) || a.created_at.localeCompare(b.created_at),
  name: (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  created_desc: (a, b) => b.created_at.localeCompare(a.created_at),
}

export function filterEvents(events, filters = DEFAULT_FILTERS, today = todayISO()) {
  const { q = '', type = '', status = '', date = 'all', sort = DEFAULT_FILTERS.sort } = filters
  return (events ?? [])
    .filter(
      (event) =>
        matchesSearch(event, q) &&
        (!type || event.event_type === type) &&
        (!status || event.status === status) &&
        matchesDate(event, date, today),
    )
    .sort(COMPARATORS[sort] ?? COMPARATORS.start_desc)
}

/** Whether any filter differs from the defaults (to offer "Clear filters"). */
export function hasActiveFilters(filters) {
  return Object.entries(DEFAULT_FILTERS).some(([key, value]) => key !== 'sort' && (filters[key] ?? value) !== value)
}
