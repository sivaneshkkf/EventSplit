import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EventWorkspaceLayout } from '@/components/layout/EventWorkspaceLayout'
import { highlightEvent } from '@/features/event-management/allEvents/allEventsRules'
import { RequireEventMember } from '@/routes/RequireEventMember'
import { getCoverUrls, listMyEvents } from '@/services/event.service'
import { getMyMembership } from '@/services/member.service'
import { getMyProfile } from '@/services/profile.service'
import { LocationProbe, renderRoutes } from '../test-utils'

vi.mock('@/services/profile.service', () => ({ getMyProfile: vi.fn(), updateMyProfile: vi.fn() }))
vi.mock('@/services/member.service', () => ({ getMyMembership: vi.fn() }))
vi.mock('@/services/event.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listMyEvents: vi.fn(),
  getCoverUrls: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const KODAI = '44444444-4444-4444-8444-444444444441'
const OOTY = '44444444-4444-4444-8444-444444444442'
const MUNNAR = '44444444-4444-4444-8444-444444444443'

const EVENTS = [
  {
    id: KODAI,
    name: 'Kodaikanal Trip',
    event_type: 'travel',
    status: 'active',
    location: 'Kodaikanal',
    start_date: '2026-12-20',
    end_date: '2026-12-28',
    cover_image: null,
    member_count: 17,
    my_role: 'organizer',
    created_at: '2026-12-01T10:00:00Z',
  },
  {
    id: OOTY,
    name: 'Ooty Friends Trip',
    event_type: 'tour',
    status: 'upcoming',
    location: 'Ooty',
    start_date: '2099-01-10',
    end_date: '2099-01-14',
    cover_image: null,
    member_count: 6,
    my_role: 'participant',
    created_at: '2026-12-10T10:00:00Z',
  },
  {
    id: MUNNAR,
    name: 'Bike Ride',
    event_type: 'bike_trip',
    status: 'completed',
    location: 'Munnar',
    start_date: '2026-11-02',
    end_date: '2026-11-04',
    cover_image: null,
    member_count: 1,
    my_role: 'organizer',
    created_at: '2026-12-05T10:00:00Z',
  },
]

function Page({ name }) {
  return (
    <>
      <p>{name}</p>
      <LocationProbe />
    </>
  )
}

const routes = [
  { path: '/', element: <Page name="landing body" /> },
  {
    path: 'events/:eventId',
    element: <RequireEventMember />,
    children: [
      {
        element: <EventWorkspaceLayout />,
        children: [
          { path: 'overview', element: <Page name="overview body" /> },
          { path: 'expenses', element: <Page name="expenses body" /> },
        ],
      },
    ],
  },
]

function open(path = `/events/${KODAI}/expenses`) {
  return renderRoutes(routes, { initialEntries: [path] })
}

async function openPopup(user) {
  const aside = await screen.findByRole('complementary', { name: 'Event navigation' })
  await user.click(within(aside).getByRole('button', { name: 'All Events' }))
  return screen.findByRole('dialog', { name: 'All Events' })
}

function cardNames(dialog) {
  return within(within(dialog).getByRole('list', { name: 'Events' }))
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent)
}

beforeEach(() => {
  window.localStorage.clear()
  vi.mocked(getMyProfile).mockResolvedValue({ id: 'u', full_name: 'Test User', email: 't@example.com' })
  vi.mocked(getMyMembership).mockImplementation(async (eventId) => ({
    id: `m-${eventId}`,
    role: 'organizer',
    status: 'active',
    event: EVENTS.find((event) => event.id === eventId),
  }))
  vi.mocked(listMyEvents).mockResolvedValue(EVENTS)
  vi.mocked(getCoverUrls).mockResolvedValue({})
})

describe('All Events popup', () => {
  it('opens from the sidebar and the header with only a header, tabs, search, filters and the gallery', async () => {
    const user = userEvent.setup()
    open()
    const dialog = await openPopup(user)

    expect(screen.getByTestId('location')).toHaveTextContent(`/events/${KODAI}/expenses?all-events=1`)
    expect(within(dialog).getByRole('heading', { name: 'All Events' })).toBeInTheDocument()
    expect(within(dialog).getByText('Your trips, tours and events')).toBeInTheDocument()
    expect(within(dialog).getByRole('tab', { name: 'Events' })).toHaveAttribute('aria-selected', 'true')
    expect(
      within(dialog)
        .getAllByRole('tab')
        .map((tab) => tab.textContent),
    ).toEqual(['Events', 'Summary', 'Settings'])
    expect(within(dialog).getByRole('searchbox', { name: 'Search your events' })).toHaveAttribute(
      'placeholder',
      'Search your events...',
    )
    // No bottom navigation or dashboard content inside the popup.
    expect(within(dialog).queryByRole('navigation')).not.toBeInTheDocument()

    // Each card carries the status, name, place, dates and people, newest first.
    expect(await within(dialog).findByText('Ooty Friends Trip')).toBeInTheDocument()
    expect(cardNames(dialog)).toEqual(['Ooty Friends Trip', 'Bike Ride', 'Kodaikanal Trip'])
    const ooty = within(dialog).getByRole('link', { name: /Ooty Friends Trip/ })
    expect(ooty).toHaveAttribute('href', `/events/${OOTY}/overview`)
    expect(ooty).toHaveTextContent('Upcoming')
    expect(ooty).toHaveTextContent('Ooty')
    expect(ooty).toHaveTextContent('10 Jan 2099 – 14 Jan 2099')
    expect(ooty).toHaveTextContent('6 participants')
    expect(within(dialog).getByRole('link', { name: /Bike Ride/ })).toHaveTextContent('1 participant')

    // The close button goes back to the page it was opened from.
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'All Events' })).not.toBeInTheDocument())
    expect(screen.getByTestId('location')).toHaveTextContent(`/events/${KODAI}/expenses`)

    // The header's back arrow opens it too.
    const headerButton = screen
      .getAllByRole('button', { name: 'All Events' })
      .find((button) => button.closest('header'))
    await user.click(headerButton)
    expect(await screen.findByRole('dialog', { name: 'All Events' })).toBeInTheDocument()
  })

  it('searches by name or location and filters by status', async () => {
    const user = userEvent.setup()
    open()
    const dialog = await openPopup(user)
    await within(dialog).findByText('Ooty Friends Trip')

    await user.type(within(dialog).getByRole('searchbox', { name: 'Search your events' }), 'munnar')
    expect(cardNames(dialog)).toEqual(['Bike Ride'])
    expect(within(dialog).getByText('1 of 3 events')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Clear' }))
    const filters = within(dialog).getByRole('group', { name: 'Filter by status' })
    expect(
      within(filters)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['All3', 'Active1', 'Upcoming1', 'Completed1'])
    await user.click(within(filters).getByRole('button', { name: /Active/ }))
    expect(within(filters).getByRole('button', { name: /Active/ })).toHaveAttribute('aria-pressed', 'true')
    expect(cardNames(dialog)).toEqual(['Kodaikanal Trip'])

    await user.type(within(dialog).getByRole('searchbox', { name: 'Search your events' }), 'ooty')
    expect(within(dialog).getByRole('heading', { name: 'No events match' })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Clear search and filters' }))
    expect(cardNames(dialog)).toHaveLength(3)
  })

  it("closes and opens the event's overview when a card is clicked; back returns to where it was opened", async () => {
    const user = userEvent.setup()
    const { router } = open()
    const dialog = await openPopup(user)

    await user.click(await within(dialog).findByRole('link', { name: /Ooty Friends Trip/ }))
    expect(await screen.findByText('overview body')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(`/events/${OOTY}/overview`)
    expect(screen.queryByRole('dialog', { name: 'All Events' })).not.toBeInTheDocument()
    expect(getMyMembership).toHaveBeenCalledWith(OOTY, expect.anything())

    await router.navigate(-1)
    expect(await screen.findByText('expenses body')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(`/events/${KODAI}/expenses`)
    expect(screen.queryByRole('dialog', { name: 'All Events' })).not.toBeInTheDocument()
  })

  it('Summary counts each status, opens the gallery filtered, and shows the event happening now', async () => {
    const user = userEvent.setup()
    open()
    const dialog = await openPopup(user)
    await within(dialog).findByText('Ooty Friends Trip')

    await user.click(within(dialog).getByRole('tab', { name: 'Summary' }))
    expect(within(dialog).getByRole('tab', { name: 'Summary' })).toHaveAttribute('aria-selected', 'true')
    const tiles = within(dialog)
      .getAllByRole('button', { name: /Show in gallery/ })
      .map((tile) => tile.textContent.replace('Show in gallery', ''))
    expect(tiles).toEqual(['3All events', '1Active', '1Upcoming', '1Completed'])
    expect(within(dialog).getByRole('heading', { name: 'Happening now' })).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: /Kodaikanal Trip/ })).toHaveAttribute(
      'href',
      `/events/${KODAI}/overview`,
    )

    await user.click(within(dialog).getByRole('button', { name: /1Upcoming/ }))
    expect(within(dialog).getByRole('tab', { name: 'Events' })).toHaveAttribute('aria-selected', 'true')
    expect(within(dialog).getByRole('button', { name: /^Upcoming/ })).toHaveAttribute('aria-pressed', 'true')
    expect(cardNames(dialog)).toEqual(['Ooty Friends Trip'])
  })

  it('Settings: sort order and hiding completed events under All, saved on this device', async () => {
    const user = userEvent.setup()
    open()
    let dialog = await openPopup(user)
    await within(dialog).findByText('Ooty Friends Trip')

    await user.click(within(dialog).getByRole('tab', { name: 'Settings' }))
    await user.click(within(dialog).getByRole('radio', { name: 'Name (A–Z)' }))
    await user.click(within(dialog).getByRole('switch', { name: /Show completed events under All/ }))
    expect(JSON.parse(window.localStorage.getItem('eventsplit.allEvents.prefs'))).toEqual({
      sort: 'name',
      includeCompleted: false,
    })

    await user.click(within(dialog).getByRole('tab', { name: 'Events' }))
    expect(cardNames(dialog)).toEqual(['Kodaikanal Trip', 'Ooty Friends Trip'])
    // The Completed filter still shows them.
    await user.click(within(dialog).getByRole('button', { name: /^Completed/ }))
    expect(cardNames(dialog)).toEqual(['Bike Ride'])

    // Kept after closing and opening again.
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'All Events' })).not.toBeInTheDocument())
    dialog = await openPopup(user)
    await within(dialog).findByText('Ooty Friends Trip')
    expect(cardNames(dialog)).toEqual(['Kodaikanal Trip', 'Ooty Friends Trip'])
  })

  it('shows a way to create the first event when there are none', async () => {
    vi.mocked(listMyEvents).mockResolvedValue([])
    const user = userEvent.setup()
    open()
    const dialog = await openPopup(user)
    expect(await within(dialog).findByRole('heading', { name: 'No events yet' })).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'Create Event' })).toHaveAttribute('href', '/events/create')
  })
})

describe('highlightEvent', () => {
  it('prefers the event happening now, then the next upcoming one', () => {
    expect(highlightEvent(EVENTS, '2026-12-22')).toEqual({ event: EVENTS[0], label: 'Happening now' })
    expect(highlightEvent([EVENTS[1], EVENTS[2]], '2026-12-22')).toEqual({ event: EVENTS[1], label: 'Next up' })
    expect(highlightEvent([EVENTS[2]], '2026-12-22')).toBeNull()
    expect(highlightEvent(undefined)).toBeNull()
  })
})
