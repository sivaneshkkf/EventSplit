import {
  Activity,
  BarChart3,
  Bell,
  Calculator,
  CalendarPlus,
  Home,
  LayoutDashboard,
  Pencil,
  Receipt,
  Settings,
  Users,
  Wallet,
} from 'lucide-react'

/**
 * Global navigation (main layout): the landing page with every event, plus
 * the pages that belong to the account rather than to one event. Everything
 * event-specific lives in the event workspace (EVENT_NAV).
 */
export const MAIN_NAV = [
  { key: 'home', label: 'All Events', shortLabel: 'Home', icon: Home, to: '/' },
  { key: 'create', label: 'Create Event', shortLabel: 'Create', icon: CalendarPlus, to: '/events/create' },
  { key: 'notifications', label: 'Notifications', shortLabel: 'Alerts', icon: Bell, to: '/notifications' },
  { key: 'settings', label: 'Settings', icon: Settings, to: '/settings' },
]

/** The destinations on the phone's bottom bar; the rest live under "More". */
export const BOTTOM_NAV_KEYS = ['home', 'create', 'notifications', 'settings']

/**
 * The event workspace's five destinations, in workflow order (mobile-first
 * spec §3): the phone's bottom bar and the desktop sidebar. `path` is the
 * segment after the event id; `shortLabel` is what fits the bottom bar.
 */
export const EVENT_NAV = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard, path: 'overview' },
  { key: 'participants', label: 'Participants', shortLabel: 'Members', icon: Users, path: 'participants' },
  { key: 'collections', label: 'Collections', icon: Wallet, path: 'collections' },
  { key: 'expenses', label: 'Expenses', icon: Receipt, path: 'expenses' },
  { key: 'split', label: 'Split', icon: Calculator, path: 'split' },
]

/**
 * Pages reached from the event's secondary menu ("⋯"), not from the main
 * navigation. `organizerOnly` entries are hidden from other roles (and the
 * route itself is guarded).
 */
export const EVENT_MENU = [
  { key: 'edit', label: 'Edit event details', icon: Pencil, path: 'settings#details', organizerOnly: true },
  { key: 'settings', label: 'Event settings', icon: Settings, path: 'settings#collection', organizerOnly: true },
  { key: 'reports', label: 'Reports and export', icon: BarChart3, path: 'reports' },
  { key: 'activity', label: 'Activity history', icon: Activity, path: 'activity' },
]

/** Every page of the workspace, for titles and the active state (menu pages included). */
export const EVENT_SECTIONS = [
  ...EVENT_NAV,
  { key: 'settings', label: 'Event settings', icon: Settings, path: 'settings' },
  { key: 'reports', label: 'Reports and export', icon: BarChart3, path: 'reports' },
  { key: 'activity', label: 'Activity history', icon: Activity, path: 'activity' },
]

/**
 * Older event paths, still accepted (old links, bookmarks, notifications) and
 * redirected. A target may carry a query string (the Split page's views).
 */
export const LEGACY_EVENT_PATHS = {
  dashboard: 'overview',
  members: 'participants',
  collection: 'collections',
  splits: 'split',
  fund: 'split?view=fund',
  settlements: 'split?view=payments',
}

/** The workspace path of one section of an event. */
export const eventPath = (eventId, section = 'overview') => `/events/${eventId}/${section}`

/** The secondary-menu entries a member with this role sees. */
export function eventMenuFor(role) {
  return EVENT_MENU.filter((item) => !item.organizerOnly || role === 'organizer')
}

function startsWithSegment(pathname, base) {
  return pathname === base || pathname.startsWith(`${base}/`)
}

/** The workspace section the path belongs to (e.g. expenses/create -> expenses), or null. */
export function eventSectionFor(pathname, eventId) {
  if (!eventId) return null
  return EVENT_SECTIONS.find((item) => startsWithSegment(pathname, eventPath(eventId, item.path))) ?? null
}

/** Whether a global nav item is the current page ("All Events" only on the landing page itself). */
export function isNavItemActive(item, pathname) {
  if (item.to === '/') return pathname === '/'
  return startsWithSegment(pathname, item.to)
}
