/**
 * Date helpers. Event dates are Postgres `date` values, sent as plain
 * "YYYY-MM-DD" strings. They are compared as strings (which sort correctly)
 * and formatted without going through UTC, so they never shift by a day.
 */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function pad(n) {
  return String(n).padStart(2, '0')
}

/** Today in the user's local time zone, as "YYYY-MM-DD". */
export function todayISO(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function isISODate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
}

function toLocalDate(value) {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** "2027-01-10" → "10 Jan 2027". */
export function formatDate(value) {
  if (!value || !isISODate(value)) return null
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    toLocalDate(value),
  )
}

/** "10 Jan 2027 – 14 Jan 2027", or one date when there is no end (or it is the same day). */
export function formatDateRange(start, end) {
  const from = formatDate(start)
  const to = end && end !== start ? formatDate(end) : null
  return [from, to].filter(Boolean).join(' – ')
}

/** The same range without repeating the month or year: "10 – 14 Jan 2027", "28 Jan – 2 Feb 2027". For tight spaces. */
export function formatDateRangeShort(start, end) {
  if (!isISODate(start) || !isISODate(end) || end === start) return formatDateRange(start, end)
  const sameYear = start.slice(0, 4) === end.slice(0, 4)
  if (!sameYear) return formatDateRange(start, end)
  const sameMonth = start.slice(0, 7) === end.slice(0, 7)
  const from = new Intl.DateTimeFormat('en-IN', { day: 'numeric', ...(sameMonth ? {} : { month: 'short' }) })
  return `${from.format(toLocalDate(start))} – ${formatDate(end)}`
}

/** A timestamp (ISO string) → "17 Dec 2026, 4:05 pm". */
export function formatDateTime(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

const UNITS = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
]

/** A timestamp → "3 hours ago", "yesterday", "just now". */
export function formatRelative(value, now = new Date()) {
  if (!value) return ''
  const seconds = Math.round((new Date(value).getTime() - now.getTime()) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 45) return 'just now'
  const rtf = new Intl.RelativeTimeFormat('en-IN', { numeric: 'auto' })
  for (const [unit, size] of UNITS) {
    if (abs >= size) return rtf.format(Math.round(seconds / size), unit)
  }
  return rtf.format(Math.round(seconds / 60), 'minute')
}

/**
 * The status an event's dates suggest, for a new event: upcoming before it
 * starts, active while it runs, completed after it ends. A one-day event
 * (no end date) is active on its start date.
 */
export function statusForDates(start, end, today = todayISO()) {
  const last = end || start
  if (start > today) return 'upcoming'
  if (last < today) return 'completed'
  return 'active'
}
