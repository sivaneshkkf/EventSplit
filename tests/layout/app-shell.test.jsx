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
          { path: 'dashboard', element: <p>dashboard body</p> },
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
  it('shows the event, its grouped sections and the way back, without global navigation', async () => {
    asMember('participant')
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/expenses`] })

    const nav = await screen.findByRole('navigation', { name: 'Event' })
    const aside = screen.getByRole('complementary', { name: 'Event navigation' })
    expect(within(aside).getByText('Ooty Friends Trip')).toBeInTheDocument()
    for (const group of ['Overview', 'Management', 'Financial', 'Other']) {
      expect(within(nav).getByText(group)).toBeInTheDocument()
    }
    expect(within(nav).getByRole('link', { name: 'Expenses' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Event Fund' })).toHaveAttribute('href', `/events/${EVENT_ID}/fund`)
    expect(within(nav).getByRole('link', { name: 'Split Management' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/splits`,
    )
    // Organizer-only.
    expect(within(nav).queryByRole('link', { name: 'Event Settings' })).not.toBeInTheDocument()

    expect(within(aside).getByRole('link', { name: 'All Events' })).toHaveAttribute('href', '/')
    expect(within(aside).getByRole('button', { name: 'Logout' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument()

    // Breadcrumb and the section's title.
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Ooty Friends Trip' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/dashboard`,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Expenses' })).toBeInTheDocument()
    expect(screen.getByText('expenses body')).toBeInTheDocument()
  })

  it('keeps a section active on its sub-pages, without a second title', async () => {
    asMember('participant')
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/expenses/create`] })
    const nav = await screen.findByRole('navigation', { name: 'Event' })
    expect(within(nav).getByRole('link', { name: 'Expenses' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('shows Event Settings to the organizer', async () => {
    asMember('organizer')
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/dashboard`] })
    const nav = await screen.findByRole('navigation', { name: 'Event' })
    expect(within(nav).getByRole('link', { name: 'Event Settings' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/settings`,
    )
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
  })

  it('collapses the sidebar to icons and remembers it', async () => {
    asMember('participant')
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/dashboard`] })
    await screen.findByRole('navigation', { name: 'Event' })
    await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
    expect(window.localStorage.getItem('eventsplit.workspaceSidebarCollapsed')).toBe('true')
  })

  it('opens the menu drawer on phones and closes it after navigating', async () => {
    asMember('participant')
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/dashboard`] })
    await userEvent.click(await screen.findByRole('button', { name: 'Open event menu' }))
    const drawer = screen.getByRole('dialog', { name: 'Ooty Friends Trip menu' })
    await userEvent.click(within(drawer).getByRole('link', { name: 'Expenses' }))
    expect(await screen.findByText('expenses body')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Ooty Friends Trip menu' })).not.toBeInTheDocument()
  })
})
