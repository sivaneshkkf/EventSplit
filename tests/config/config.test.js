import { describe, expect, it } from 'vitest'
import {
  EVENT_MENU,
  EVENT_NAV,
  EVENT_SECTIONS,
  eventMenuFor,
  eventPath,
  eventSectionFor,
  LEGACY_EVENT_PATHS,
  SETTINGS_PATH,
} from '@/config/navigation'
import { ALL_EVENTS_TABS } from '@/features/event-management/allEvents/allEventsRules'
import { shouldRetryQuery } from '@/config/queryClient'

const EVENT_ID = '11111111-1111-4111-8111-111111111111'

describe('navigation', () => {
  it('uses the landing page tabs as the global navigation, Events first', () => {
    expect(ALL_EVENTS_TABS.map((tab) => tab.label)).toEqual(['Events', 'Groups', 'Summary', 'Settings'])
    expect(SETTINGS_PATH).toBe('/?tab=settings')
  })

  it('has the five event destinations in workflow order (mobile-first spec §4)', () => {
    expect(EVENT_NAV.map((entry) => entry.shortLabel ?? entry.label)).toEqual([
      'Overview',
      'Members',
      'Collections',
      'Expenses',
      'Split',
    ])
    expect(EVENT_NAV.map((entry) => entry.path)).toEqual([
      'overview',
      'participants',
      'collections',
      'expenses',
      'split',
    ])
  })

  it('keeps reports, activity and settings in the event menu, settings organizer-only', () => {
    expect(EVENT_MENU.map((entry) => entry.key)).toEqual(['edit', 'settings', 'reports', 'activity'])
    const keys = (role) => eventMenuFor(role).map((entry) => entry.key)
    expect(keys('organizer')).toEqual(['edit', 'settings', 'reports', 'activity'])
    expect(keys('admin')).toEqual(['reports', 'activity'])
    expect(keys('participant')).toEqual(['reports', 'activity'])
  })

  it('builds workspace paths that keep the event id', () => {
    expect(eventPath(EVENT_ID)).toBe(`/events/${EVENT_ID}/overview`)
    expect(eventPath(EVENT_ID, 'split')).toBe(`/events/${EVENT_ID}/split`)
  })

  it('finds the section of a path, sub-pages and menu pages included', () => {
    expect(eventSectionFor(`/events/${EVENT_ID}/expenses/abc/edit`, EVENT_ID).key).toBe('expenses')
    expect(eventSectionFor(`/events/${EVENT_ID}/split`, EVENT_ID).key).toBe('split')
    expect(eventSectionFor(`/events/${EVENT_ID}/reports`, EVENT_ID).key).toBe('reports')
    expect(eventSectionFor(`/events/${EVENT_ID}/splitter`, EVENT_ID)).toBeNull()
    expect(eventSectionFor('/settings', null)).toBeNull()
  })

  it('maps every older event path to an existing section', () => {
    const sections = EVENT_SECTIONS.map((entry) => entry.path)
    for (const target of Object.values(LEGACY_EVENT_PATHS)) expect(sections).toContain(target.split('?')[0])
    expect(LEGACY_EVENT_PATHS.settlements).toBe('split?view=payments')
    expect(LEGACY_EVENT_PATHS.fund).toBe('split?view=fund')
  })
})

describe('query retry policy', () => {
  it('does not retry errors a retry cannot fix', () => {
    expect(shouldRetryQuery(0, { code: '42501' })).toBe(false)
    expect(shouldRetryQuery(0, { code: 'SUPABASE_NOT_CONFIGURED' })).toBe(false)
    expect(shouldRetryQuery(0, { message: 'TypeError: Failed to fetch' })).toBe(false) // postgrest-js already retried
  })

  it('retries other errors once', () => {
    expect(shouldRetryQuery(0, { message: 'boom' })).toBe(true)
    expect(shouldRetryQuery(1, { message: 'boom' })).toBe(false)
  })
})
