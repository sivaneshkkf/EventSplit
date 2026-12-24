import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { galleryEvents, readAllEventsParams } from '@/features/event-management/allEvents/allEventsRules'
import { routes } from '@/routes/routes'
import { getCoverUrls, listMyEvents } from '@/services/event.service'
import { getMyMembership } from '@/services/member.service'
import { countUnreadNotifications } from '@/services/notification.service'
import { getMyPreferences, getMyProfile } from '@/services/profile.service'
import { makeAuth, renderRoutes } from '../test-utils'

// The app's real route table, with the pages behind it stubbed.
vi.mock('@/pages/events/EventOverviewPage', () => ({ default: () => <p>overview body</p> }))
vi.mock('@/pages/expenses/ExpensesPage', () => ({ default: () => <p>expenses body</p> }))
vi.mock('@/pages/events/CreateEventPage', () => ({ default: () => <p>create event form</p> }))
vi.mock('@/pages/notifications/NotificationsPage', () => ({ default: () => <p>notifications body</p> }))
vi.mock('@/pages/settings/ProfilePage', () => ({ default: () => <p>profile body</p> }))
vi.mock('@/pages/auth/LoginPage', () => ({ default: () => <p>login form</p> }))
vi.mock('@/db/indexedDB', async () => {
  const { memoryTable } = await import('../memoryDb')
  return { db: { expenseDrafts: memoryTable(), collectionDrafts: memoryTable(), queryCache: memoryTable() } }
})
vi.mock('@/services/profile.service', () => ({
  getMyProfile: vi.fn(),
  getMyPreferences: vi.fn(),
  updateMyPreferences: vi.fn(),
  updateMyProfile: vi.fn(),
}))
vi.mock('@/services/notification.service', () => ({ countUnreadNotifications: vi.fn(), listNotifications: vi.fn() }))
vi.mock('@/services/member.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getMyMembership: vi.fn(),
}))
vi.mock('@/services/event.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listMyEvents: vi.fn(),
  getCoverUrls: vi.fn(),
}))
vi.mock('@/services/group.service', () => ({
  getDirectory: vi.fn().mockResolvedValue({ profiles: [], groups: [] }),
  getMemberImageUrls: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const KODAI = '44444444-4444-4444-8444-444444444441'
const OOTY = '44444444-4444-4444-8444-444444444442'
const MUNNAR = '44444444-4444-4444-8444-444444444443'

const base = { event_type: 'travel', cover_image: null, my_role: 'organizer' }
const EVENTS = [
  {
    ...base,
    id: KODAI,
    name: 'Kodaikanal Trip',
    status: 'active',
    location: 'Kodaikanal',
    start_date: '2026-12-20',
    end_date: '2026-12-28',
    cover_image: 'kodai/cover.webp',
    member_count: 17,
    created_at: '2026-12-01T10:00:00Z',
  },
  {
    ...base,
    id: OOTY,
    name: 'Ooty Friends Trip',
    status: 'upcoming',
    location: 'Ooty',
    start_date: '2099-01-10',
    end_date: '2099-01-14',
    member_count: 6,
    created_at: '2026-12-10T10:00:00Z',
  },
  {
    ...base,
    id: MUNNAR,
    name: 'Bike Ride',
    status: 'completed',
    location: 'Munnar',
    start_date: '2026-11-02',
    end_date: '2026-11-04',
    member_count: 1,
    created_at: '2026-12-05T10:00:00Z',
  },
]

function open(path = '/', options) {
  const utils = renderRoutes(routes, { initialEntries: [path], ...options })
  const url = () => `${utils.router.state.location.pathname}${utils.router.state.location.search}`
  return { ...utils, url }
}

const gallery = () => screen.findByRole('list', { name: 'Events' })
const cardNames = () =>
  within(screen.getByRole('list', { name: 'Events' }))
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent)
const search = () => screen.getByRole('searchbox', { name: 'Search your events' })
const tab = (name) => screen.getByRole('tab', { name })

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.mocked(getMyProfile).mockResolvedValue({ id: 'u', full_name: 'Siva Kumar', email: 's@example.com' })
  vi.mocked(getMyPreferences).mockResolvedValue({ defaultCurrency: 'INR', notificationPreferences: {} })
  vi.mocked(countUnreadNotifications).mockResolvedValue(3)
  vi.mocked(getMyMembership).mockImplementation(async (eventId) => ({
    id: `m-${eventId}`,
    role: 'organizer',
    status: 'active',
    event: EVENTS.find((event) => event.id === eventId),
  }))
  vi.mocked(listMyEvents).mockResolvedValue(EVENTS)
  vi.mocked(getCoverUrls).mockResolvedValue({ 'kodai/cover.webp': 'https://img.test/kodai.webp' })
})

describe('All Events: the landing page', () => {
  it('opens straight after sign-in with the header, four tabs, one search, the filters and one gallery', async () => {
    const { url } = open('/login')
    const list = await gallery()
    expect(url()).toBe('/')

    expect(screen.getByRole('heading', { level: 1, name: 'All Events' })).toBeInTheDocument()
    expect(screen.getByText('Your trips, tours and events')).toBeInTheDocument()
    expect(screen.getByText('3 events')).toBeInTheDocument()
    const tabs = screen.getAllByRole('tab').map((item) => item.textContent)
    expect(tabs).toEqual(['Events', 'Groups', 'Summary', 'Settings'])
    expect(tab('Events')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getAllByRole('searchbox')).toHaveLength(1)

    // Newest first; each card carries the photo, status, name, place, dates and people.
    expect(cardNames()).toEqual(['Ooty Friends Trip', 'Bike Ride', 'Kodaikanal Trip'])
    const ooty = within(list).getByRole('link', { name: /Ooty Friends Trip/ })
    expect(ooty).toHaveAttribute('href', `/events/${OOTY}/overview`)
    for (const text of ['Upcoming', 'Ooty', '10 – 14 Jan 2099', '6 participants']) expect(ooty).toHaveTextContent(text)
    const kodai = within(list).getByRole('link', { name: /Kodaikanal Trip/ })
    await waitFor(() => expect(kodai.querySelector('img')).toHaveAttribute('src', 'https://img.test/kodai.webp'))
    expect(within(list).getByRole('link', { name: /Bike Ride/ })).toHaveTextContent('1 participant')

    // Nothing of the old dashboard: no welcome banner, "My Events", sidebar or bottom bar, popup or money.
    expect(screen.queryByText(/Welcome to EventSplit|My Events/)).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText(/₹|\$/)).not.toBeInTheDocument()
  })

  it('has Create Event, notifications with the unread count, and the profile menu in the header', async () => {
    const user = userEvent.setup()
    const { router, url } = open()
    await gallery()
    const header = screen.getByRole('banner')

    await user.click(within(header).getByRole('link', { name: 'Create Event' }))
    expect(await screen.findByText('create event form')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'All Events' }))
    await gallery()

    await user.click(await screen.findByRole('link', { name: 'Notifications, 3 unread' }))
    expect(await screen.findByText('notifications body')).toBeInTheDocument()
    await act(() => router.navigate('/'))

    await user.click(await screen.findByRole('button', { name: 'Account menu for Siva Kumar' }))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Profile', 'Settings', 'Sign out'])
    await user.click(screen.getByRole('menuitem', { name: 'Settings' }))
    expect(url()).toBe('/?tab=settings')
    expect(tab('Settings')).toHaveAttribute('aria-selected', 'true')
  })

  it('signs out from the profile menu', async () => {
    const user = userEvent.setup()
    const auth = makeAuth()
    open('/', { auth })
    await user.click(await screen.findByRole('button', { name: 'Account menu for Siva Kumar' }))
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    expect(auth.signOut).toHaveBeenCalledOnce()
  })

  it('searches by name or location and filters by status, kept in the URL', async () => {
    const user = userEvent.setup()
    const { url } = open()
    await gallery()

    await user.type(search(), 'munnar')
    expect(cardNames()).toEqual(['Bike Ride'])
    expect(screen.getByText('1 of 3 events')).toBeInTheDocument()
    expect(url()).toBe('/?q=munnar')

    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(url()).toBe('/')
    const filters = within(screen.getByRole('group', { name: 'Filter by status' }))
    expect(filters.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'All3',
      'Active1',
      'Upcoming1',
      'Completed1',
    ])
    await user.click(filters.getByRole('button', { name: /Active/ }))
    expect(filters.getByRole('button', { name: /Active/ })).toHaveAttribute('aria-pressed', 'true')
    expect(cardNames()).toEqual(['Kodaikanal Trip'])
    expect(url()).toBe('/?status=active')

    await user.type(search(), 'ooty')
    expect(screen.getByRole('heading', { name: 'No events match' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear search and filters' }))
    expect(cardNames()).toHaveLength(3)
  })

  it("opens the clicked event's overview by its id; back and the back arrow return to choose another", async () => {
    const user = userEvent.setup()
    const { router, url } = open('/?status=upcoming')
    await user.click(within(await gallery()).getByRole('link', { name: /Ooty Friends Trip/ }))
    expect(await screen.findByText('overview body')).toBeInTheDocument()
    expect(url()).toBe(`/events/${OOTY}/overview`)
    expect(getMyMembership).toHaveBeenCalledWith(OOTY, expect.anything())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // The event has its own five sections.
    const sections = within(screen.getByRole('navigation', { name: 'Event sections' })).getAllByRole('link')
    expect(sections.map((link) => link.textContent)).toEqual([
      'Overview',
      'Members',
      'Collections',
      'Expenses',
      'Split',
    ])

    // The browser's back button keeps the filter.
    await act(() => router.navigate(-1))
    await gallery()
    expect(url()).toBe('/?status=upcoming')
    expect(cardNames()).toEqual(['Ooty Friends Trip'])

    // "All Events" in the header starts over with every event.
    await user.click(within(await gallery()).getByRole('link', { name: /Ooty Friends Trip/ }))
    await screen.findByText('overview body')
    await user.click(within(screen.getByRole('banner')).getByRole('link', { name: 'All Events' }))
    await user.click(within(await gallery()).getByRole('link', { name: /Kodaikanal Trip/ }))
    await screen.findByText('overview body')
    expect(url()).toBe(`/events/${KODAI}/overview`)
  })

  it('opens an event at the top, and All Events where it was left', async () => {
    const user = userEvent.setup()
    const { router } = open()
    const card = within(await gallery()).getByRole('link', { name: /Kodaikanal Trip/ })
    window.scrollY = 640
    window.dispatchEvent(new Event('scroll'))
    await user.click(card)
    await screen.findByText('overview body')
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 0)
    await act(() => router.navigate(-1))
    await gallery()
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 640)

    // After creating an event, the gallery opens at the top: that event is first.
    await act(() => router.navigate('/profile'))
    await act(() => router.navigate('/', { state: { createdEventId: KODAI } }))
    await gallery()
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 0)
    expect(cardNames()[0]).toBe('Kodaikanal Trip')

    // Searching stays on the same page, so it doesn't move it.
    vi.mocked(window.scrollTo).mockClear()
    await user.type(search(), 'o')
    expect(window.scrollTo).not.toHaveBeenCalled()
    window.scrollY = 0
  })

  it('Summary shows the four counts, each opening the gallery filtered to it', async () => {
    const user = userEvent.setup()
    const { url } = open()
    await gallery()
    await user.click(tab('Summary'))
    expect(url()).toBe('/?tab=summary')
    const tiles = screen.getAllByRole('button', { name: /Show in gallery/ })
    expect(tiles.map((tile) => tile.textContent.replace('Show in gallery', ''))).toEqual([
      '3Total Events',
      '1Active Events',
      '1Upcoming Events',
      '1Completed Events',
    ])
    // The gallery isn't repeated here.
    expect(screen.queryByRole('list', { name: 'Events' })).not.toBeInTheDocument()

    await user.click(tiles[2])
    expect(url()).toBe('/?status=upcoming')
    expect(tab('Events')).toHaveAttribute('aria-selected', 'true')
    expect(cardNames()).toEqual(['Ooty Friends Trip'])
  })

  it('Settings holds the account, the gallery options and the app settings', async () => {
    const user = userEvent.setup()
    open()
    await gallery()
    await user.click(tab('Settings'))
    expect(await screen.findByRole('link', { name: 'Profile and password' })).toHaveAttribute('href', '/profile')
    expect(await screen.findByRole('heading', { name: 'Currency' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear offline copy' })).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: 'Name (A–Z)' }))
    await user.click(screen.getByRole('switch', { name: /Show completed events under All/ }))
    expect(JSON.parse(window.localStorage.getItem('eventsplit.allEvents.prefs'))).toEqual({
      sort: 'name',
      includeCompleted: false,
    })
    await user.click(tab('Events'))
    expect(cardNames()).toEqual(['Kodaikanal Trip', 'Ooty Friends Trip'])
    // The Completed filter still shows them.
    await user.click(screen.getByRole('button', { name: /^Completed/ }))
    expect(cardNames()).toEqual(['Bike Ride'])
  })

  it('moves between tabs with the arrow keys', async () => {
    const user = userEvent.setup()
    open()
    await gallery()
    tab('Events').focus()
    await user.keyboard('{ArrowRight}')
    expect(tab('Groups')).toHaveFocus()
    expect(tab('Groups')).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(tab('Settings')).toHaveFocus()
  })

  it.each([
    ['/dashboard', '/'],
    ['/events?q=goa', '/?q=goa'],
    ['/settings#notifications', '/?tab=settings'],
    ['/?tab=nonsense&status=nonsense', '/?tab=nonsense&status=nonsense'],
  ])('old link %s opens the landing page', async (from, to) => {
    const { url } = open(from)
    expect(await screen.findByRole('heading', { level: 1, name: 'All Events' })).toBeInTheDocument()
    await waitFor(() => expect(url()).toBe(to))
    expect(screen.getByRole('tab', { selected: true })).toBeInTheDocument()
  })

  it('shows a way to create the first event, and an error with a working retry', async () => {
    const user = userEvent.setup()
    vi.mocked(listMyEvents).mockRejectedValueOnce(new Error('boom')).mockResolvedValue([])
    open()
    expect(await screen.findByText("Couldn't load your events")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'No events yet' })).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Create Event' })).toHaveAttribute(
      'href',
      '/events/create',
    )
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })
})

describe('All Events rules', () => {
  it('puts the event just created first, whatever the sort order and settings', () => {
    const ids = (options) => galleryEvents(EVENTS, options).map((event) => event.id)
    expect(ids({ sort: 'name' })).toEqual([MUNNAR, KODAI, OOTY])
    expect(ids({ sort: 'name', includeCompleted: false })).toEqual([KODAI, OOTY])
    expect(ids({ sort: 'name', includeCompleted: false, createdId: MUNNAR })).toEqual([MUNNAR, KODAI, OOTY])
    expect(ids({ sort: 'name', createdId: 'not-loaded-yet' })).toEqual([MUNNAR, KODAI, OOTY])
    expect(galleryEvents(undefined, { createdId: MUNNAR })).toEqual([])
  })

  it('reads the tab, search and status from the URL, ignoring unknown values', () => {
    const read = (query) => readAllEventsParams(new URLSearchParams(query))
    const none = { tab: 'events', q: '', status: '', group: '' }
    expect(read('')).toEqual(none)
    expect(read('tab=summary&q=ooty&status=active')).toEqual({ ...none, tab: 'summary', q: 'ooty', status: 'active' })
    expect(read('tab=x&status=draft')).toEqual(none)
    expect(read('tab=groups&group=g1')).toEqual({ ...none, tab: 'groups', group: 'g1' })
  })
})
