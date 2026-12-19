import { describe, expect, it } from 'vitest'
import {
  EVENT_NAV_GROUPS,
  eventNavFor,
  eventPath,
  eventSectionFor,
  isNavItemActive,
  LEGACY_EVENT_PATHS,
  MAIN_NAV,
} from '@/config/navigation'
import { shouldRetryQuery } from '@/config/queryClient'

const EVENT_ID = '11111111-1111-4111-8111-111111111111'

describe('navigation', () => {
  it('keeps the global navigation to the landing page and account pages', () => {
    expect(MAIN_NAV.map((entry) => entry.to)).toEqual(['/', '/events/create', '/notifications', '/settings'])
  })

  it('groups the event workspace as the redesign specifies', () => {
    expect(EVENT_NAV_GROUPS.map((group) => [group.label, group.items.map((entry) => entry.label)])).toEqual([
      ['Overview', ['Dashboard']],
      ['Management', ['Participants', 'Initial Collection', 'Event Fund', 'Expenses', 'Split Management']],
      ['Financial', ['Settlements', 'Reports']],
      ['Other', ['Activity History', 'Event Settings']],
    ])
  })

  it('keeps event settings organizer-only', () => {
    const labels = (role) => eventNavFor(role).flatMap((group) => group.items.map((entry) => entry.key))
    expect(labels('organizer')).toContain('settings')
    expect(labels('admin')).not.toContain('settings')
    expect(labels('participant')).not.toContain('settings')
  })

  it('builds workspace paths that keep the event id', () => {
    expect(eventPath(EVENT_ID)).toBe(`/events/${EVENT_ID}/dashboard`)
    expect(eventPath(EVENT_ID, 'fund')).toBe(`/events/${EVENT_ID}/fund`)
  })

  it('finds the section of a path, sub-pages included', () => {
    expect(eventSectionFor(`/events/${EVENT_ID}/expenses/abc/edit`, EVENT_ID).key).toBe('expenses')
    expect(eventSectionFor(`/events/${EVENT_ID}/fund`, EVENT_ID).key).toBe('fund')
    expect(eventSectionFor(`/events/${EVENT_ID}/fundraiser`, EVENT_ID)).toBeNull()
    expect(eventSectionFor('/settings', null)).toBeNull()
  })

  it('marks "All Events" only on the landing page itself', () => {
    const home = MAIN_NAV.find((entry) => entry.key === 'home')
    expect(isNavItemActive(home, '/')).toBe(true)
    expect(isNavItemActive(home, '/settings')).toBe(false)
    expect(
      isNavItemActive(
        MAIN_NAV.find((entry) => entry.key === 'settings'),
        '/settings',
      ),
    ).toBe(true)
  })

  it('maps every pre-redesign event path to an existing section', () => {
    const sections = EVENT_NAV_GROUPS.flatMap((group) => group.items.map((entry) => entry.path))
    for (const target of Object.values(LEGACY_EVENT_PATHS)) expect(sections).toContain(target)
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
