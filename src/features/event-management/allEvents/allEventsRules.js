import { todayISO } from '@/utils/dates'

/** The status filters, in the brief's order. */
export const GALLERY_FILTERS = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
]

/** The event happening now (earliest started), else the next one to start. */
export function highlightEvent(list, today = todayISO()) {
  const byStart = [...(list ?? [])].sort((a, b) => a.start_date.localeCompare(b.start_date))
  const now = byStart.find((event) => event.status === 'active')
  if (now) return { event: now, label: 'Happening now' }
  const next = byStart.find((event) => event.status === 'upcoming' && event.start_date >= today)
  if (next) return { event: next, label: 'Next up' }
  return null
}
