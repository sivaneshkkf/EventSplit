import {
  Activity,
  BarChart3,
  Bell,
  CalendarPlus,
  HandCoins,
  Home,
  LayoutDashboard,
  PiggyBank,
  Receipt,
  Scale,
  Settings,
  Users,
  Wallet,
} from 'lucide-react'

/**
 * Global navigation (main layout): the landing page with every event, plus
 * the pages that belong to the account rather than to one event. Everything
 * event-specific lives in the event workspace (EVENT_NAV_GROUPS).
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
 * The event workspace's sidebar (one entry per page of /events/:eventId/*).
 * `path` is the segment after the event id; `organizerOnly` entries are hidden
 * from other roles (and the route itself is guarded).
 */
export const EVENT_NAV_GROUPS = [
  {
    key: 'overview',
    label: 'Overview',
    items: [{ key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, path: 'dashboard' }],
  },
  {
    key: 'management',
    label: 'Management',
    items: [
      { key: 'participants', label: 'Participants', icon: Users, path: 'participants' },
      { key: 'collections', label: 'Initial Collection', icon: Wallet, path: 'collections' },
      { key: 'fund', label: 'Event Fund', icon: PiggyBank, path: 'fund' },
      { key: 'expenses', label: 'Expenses', icon: Receipt, path: 'expenses' },
      { key: 'splits', label: 'Split Management', icon: Scale, path: 'splits' },
    ],
  },
  {
    key: 'financial',
    label: 'Financial',
    items: [
      { key: 'settlements', label: 'Settlements', icon: HandCoins, path: 'settlements' },
      { key: 'reports', label: 'Reports', icon: BarChart3, path: 'reports' },
    ],
  },
  {
    key: 'other',
    label: 'Other',
    items: [
      { key: 'activity', label: 'Activity History', icon: Activity, path: 'activity' },
      { key: 'settings', label: 'Event Settings', icon: Settings, path: 'settings', organizerOnly: true },
    ],
  },
]

export const EVENT_SECTIONS = EVENT_NAV_GROUPS.flatMap((group) => group.items)

/** Pre-redesign event paths, still accepted (old links, bookmarks, notifications) and redirected. */
export const LEGACY_EVENT_PATHS = {
  overview: 'dashboard',
  members: 'participants',
  collection: 'collections',
  split: 'splits',
}

/** The workspace path of one section of an event. */
export const eventPath = (eventId, section = 'dashboard') => `/events/${eventId}/${section}`

/** The sidebar groups a member with this role sees. */
export function eventNavFor(role) {
  return EVENT_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.organizerOnly || role === 'organizer'),
  })).filter((group) => group.items.length > 0)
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
