import { ChartPie, LayoutGrid, SlidersHorizontal, UsersRound } from 'lucide-react'
import { filterEvents } from '@/features/event-management/eventFilters'

/** The landing page's tabs: its primary navigation. The first one is the default. */
export const ALL_EVENTS_TABS = [
  { key: 'events', label: 'Events', icon: LayoutGrid },
  { key: 'groups', label: 'Groups', icon: UsersRound },
  { key: 'summary', label: 'Summary', icon: ChartPie },
  { key: 'settings', label: 'Settings', icon: SlidersHorizontal },
]

/** The status filters, in the brief's order. Other statuses (draft, cancelled, archived) show under "All". */
export const GALLERY_FILTERS = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
]

/** The page's state from its URL (?tab=&q=&status=&group=); anything unknown falls back to the default. */
export function readAllEventsParams(params) {
  const tab = params.get('tab')
  const status = params.get('status') ?? ''
  return {
    tab: ALL_EVENTS_TABS.some((item) => item.key === tab) ? tab : ALL_EVENTS_TABS[0].key,
    q: params.get('q') ?? '',
    status: GALLERY_FILTERS.some((item) => item.value === status) ? status : '',
    // The group open on the Groups tab: its id, 'all' for all saved members, or none.
    group: params.get('group') ?? '',
  }
}

/**
 * The events the gallery shows: searched, filtered and sorted. "All" leaves
 * out completed events when the setting says so. `createdId` (the event just
 * created) always comes first, whatever the sort order or that setting.
 */
export function galleryEvents(events, { q = '', status = '', sort, includeCompleted = true, createdId } = {}) {
  const list = filterEvents(events, { q, status, sort }).filter(
    (event) => status || includeCompleted || event.status !== 'completed',
  )
  const created = createdId && events?.find((event) => event.id === createdId)
  return created ? [created, ...list.filter((event) => event.id !== createdId)] : list
}
