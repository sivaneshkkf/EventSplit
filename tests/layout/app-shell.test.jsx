import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EventWorkspaceLayout } from '@/components/layout/EventWorkspaceLayout'
import { MainLayout } from '@/components/layout/MainLayout'
import { RequireEventMember } from '@/routes/RequireEventMember'
import { getMyMembership } from '@/services/member.service'
import { getMyProfile } from '@/services/profile.service'
import { renderRoutes } from '../test-utils'

vi.mock('@/services/profile.service', () => ({ getMyProfile: vi.fn(), updateMyProfile: vi.fn() }))
vi.mock('@/services/member.service', () => ({ getMyMembership: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const EVENT_ID = '33333333-3333-4333-8333-333333333333'

const routes = [
  {
    element: <MainLayout />,
    children: [
      { index: true, element: <p>landing body</p> },
      { path: 'settings', element: <p>settings body</p> },
    ],
  },
  {
    path: 'events/:eventId',
    element: <RequireEventMember />,
    children: [
      {
        element: <EventWorkspaceLayout />,
        children: [
          { path: 'overview', element: <p>overview body</p> },
          { path: 'participants', element: <p>participants body</p> },
          { path: 'split', element: <p>split body</p> },
          { path: 'reports', element: <p>reports body</p> },
          { path: 'expenses', element: <p>expenses body</p> },
          { path: 'expenses/create', element: <p>create expense body</p> },
        ],
      },
    ],
  },
]

const EVENT = {
  id: EVENT_ID,
  name: 'Ooty Friends Trip',
  event_type: 'travel',
  status: 'upcoming',
  start_date: '2027-01-10',
  end_date: '2027-01-12',
}

function asMember(role) {
  vi.mocked(getMyMembership).mockResolvedValue({ id: 'm1', role, status: 'active', event: EVENT })
}

beforeEach(() => {
  window.localStorage.clear()
  vi.mocked(getMyProfile).mockResolvedValue({
    id: 'u',
    full_name: 'Siva Kumar',
    email: 's@example.com',
    avatar_url: null,
  })
})

describe('MainLayout', () => {
  it('renders the sidebar, top bar and bottom navigation around the landing page', async () => {
    renderRoutes(routes, { initialEntries: ['/'] })
    expect(screen.getByText('landing body')).toBeInTheDocument()

    const sidebar = screen.getByRole('navigation', { name: 'Main' })
    expect(
      within(sidebar)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/', '/events/create', '/notifications', '/settings'])
    expect(within(sidebar).getByRole('link', { name: 'All Events' })).toHaveAttribute('aria-current', 'page')
    // No event-specific sections in the global navigation.
    expect(within(sidebar).queryByRole('link', { name: 'Expenses' })).not.toBeInTheDocument()

    const bottom = screen.getByRole('navigation', { name: 'Primary' })
    expect(within(bottom).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
    expect(within(bottom).getByRole('button', { name: 'More' })).toBeInTheDocument()
    expect(screen.getByRole('search')).toBeInTheDocument()

    expect(await screen.findByRole('button', { name: 'Account menu for Siva Kumar' })).toBeInTheDocument()
  })

  it('collapses the sidebar and remembers the choice', async () => {
    renderRoutes(routes, { initialEntries: ['/'] })
    await userEvent.click(screen.getByRole('button', { name: /collapse sidebar/i }))
    expect(screen.getByRole('button', { name: /expand sidebar/i })).toBeInTheDocument()
    expect(window.localStorage.getItem('eventsplit.sidebarCollapsed')).toBe('true')
  })

  it('opens the "More" sheet with the profile and sign out', async () => {
    renderRoutes(routes, { initialEntries: ['/'] })
    await userEvent.click(screen.getByRole('button', { name: 'More' }))
    const more = screen.getByRole('navigation', { name: 'More' })
    expect(within(more).getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/profile')
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })
})

describe('EventWorkspaceLayout', () => {
  it('shows the five destinations in the sidebar, the menu pages under More, and the way back', async () => {
    asMember('participant')
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/expenses`] })

    const nav = await screen.findByRole('navigation', { name: 'Event' })
    const aside = screen.getByRole('complementary', { name: 'Event navigation' })
    expect(within(aside).getByText('Ooty Friends Trip')).toBeInTheDocument()
    const links = within(nav).getAllByRole('link')
    expect(links.slice(0, 5).map((link) => link.textContent)).toEqual([
      'Overview',
      'Participants',
      'Collections',
      'Expenses',
      'Split',
    ])
    expect(within(nav).getByRole('link', { name: 'Expenses' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Split' })).toHaveAttribute('href', `/events/${EVENT_ID}/split`)
    // Secondary pages; event settings is organizer-only.
    expect(within(nav).getByRole('link', { name: 'Reports and export' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/reports`,
    )
    expect(within(nav).getByRole('link', { name: 'Activity history' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Event settings' })).not.toBeInTheDocument()

    // "All Events" opens the All Events popup (tests/features/all-events.test.jsx).
    expect(within(aside).getByRole('button', { name: 'All Events' })).toHaveAttribute('aria-haspopup', 'dialog')
    expect(within(aside).getByRole('button', { name: 'Logout' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument()

    // Header: All Events (opens the popup), the event's name (to its overview) and the section's title.
    expect(screen.getAllByRole('button', { name: 'All Events' })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Ooty Friends Trip' })[0]).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/overview`,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Expenses' })).toBeInTheDocument()
    expect(screen.getByText('expenses body')).toBeInTheDocument()
  })

  it('has the phone bottom bar: Overview, Members, Collections, Expenses, Split, keeping the event id', async () => {
    asMember('participant')
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/participants`] })
    const bar = await screen.findByRole('navigation', { name: 'Event sections' })
    const links = within(bar).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Overview', 'Members', 'Collections', 'Expenses', 'Split'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      ['overview', 'participants', 'collections', 'expenses', 'split'].map((p) => `/events/${EVENT_ID}/${p}`),
    )
    expect(within(bar).getByRole('link', { name: 'Members' })).toHaveAttribute('aria-current', 'page')

    await userEvent.click(within(bar).getByRole('link', { name: 'Split' }))
    expect(await screen.findByText('split body')).toBeInTheDocument()
    expect(within(bar).getByRole('link', { name: 'Split' })).toHaveAttribute('aria-current', 'page')
  })

  it('keeps a section active on its sub-pages, without a second title', async () => {
    asMember('participant')
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/expenses/create`] })
    const nav = await screen.findByRole('navigation', { name: 'Event' })
    expect(within(nav).getByRole('link', { name: 'Expenses' })).toHaveAttribute('aria-current', 'page')
    const bar = screen.getByRole('navigation', { name: 'Event sections' })
    expect(within(bar).getByRole('link', { name: 'Expenses' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('gives the organizer the event menu with edit details and settings', async () => {
    asMember('organizer')
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/overview`] })
    const nav = await screen.findByRole('navigation', { name: 'Event' })
    expect(within(nav).getByRole('link', { name: 'Event settings' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/settings`,
    )
    expect(within(nav).getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')

    await userEvent.click(screen.getByRole('button', { name: 'More options for Ooty Friends Trip' }))
    const menu = screen.getByRole('menu')
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Edit event details', 'Event settings', 'Reports and export', 'Activity history', 'Return to My Events'])
    expect(within(menu).getByRole('menuitem', { name: 'Edit event details' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/settings#details`,
    )
  })

  it('shows participants only the menu pages they can use, and goes there', async () => {
    asMember('participant')
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/overview`] })
    await userEvent.click(await screen.findByRole('button', { name: 'More options for Ooty Friends Trip' }))
    const menu = screen.getByRole('menu')
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Reports and export', 'Activity history', 'Return to My Events'])
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Reports and export' }))
    expect(await screen.findByText('reports body')).toBeInTheDocument()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('collapses the sidebar to icons and remembers it', async () => {
    asMember('participant')
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/overview`] })
    await screen.findByRole('navigation', { name: 'Event' })
    await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
    expect(window.localStorage.getItem('eventsplit.workspaceSidebarCollapsed')).toBe('true')
  })
})
