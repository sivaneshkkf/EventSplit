import { screen, waitFor } from '@testing-library/react'
import { Outlet } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useEventMembership } from '@/context/eventMembershipContext'
import { GuestOnly } from '@/routes/GuestOnly'
import { RequireAuth } from '@/routes/RequireAuth'
import { RequireEventMember } from '@/routes/RequireEventMember'
import { RequireEventRole } from '@/routes/RequireEventRole'
import { getMyMembership } from '@/services/member.service'
import { LocationProbe, makeAuth, renderRoutes, TEST_USER } from '../test-utils'

vi.mock('@/services/member.service', () => ({ getMyMembership: vi.fn() }))

const EVENT_ID = '22222222-2222-4222-8222-222222222222'

function MembershipProbe() {
  const membership = useEventMembership()
  return <p>role:{membership.role}</p>
}

const routes = [
  {
    element: (
      <>
        <Outlet />
        <LocationProbe />
      </>
    ),
    children: [
      {
        element: <GuestOnly />,
        children: [{ path: 'login', element: <p>login page</p> }],
      },
      { path: 'unauthorized', element: <p>unauthorized page</p> },
      {
        element: <RequireAuth />,
        children: [
          { index: true, element: <p>home page</p> },
          { path: 'events/:eventId/expenses', element: <p>private page</p> },
          {
            path: 'events/:eventId',
            element: <RequireEventMember />,
            children: [
              { path: 'overview', element: <MembershipProbe /> },
              {
                element: <RequireEventRole roles={['organizer']} />,
                children: [{ path: 'settings', element: <p>settings page</p> }],
              },
            ],
          },
        ],
      },
    ],
  },
]

beforeEach(() => {
  vi.mocked(getMyMembership).mockReset()
})

describe('RequireAuth', () => {
  it('sends signed-out users to /login with a redirect back', async () => {
    renderRoutes(routes, { initialEntries: ['/events/abc/expenses'], auth: makeAuth({ status: 'unauthenticated' }) })
    expect(await screen.findByText('login page')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/login?redirect=%2Fevents%2Fabc%2Fexpenses')
  })

  it('treats an unconfigured backend as signed out', async () => {
    renderRoutes(routes, { initialEntries: ['/'], auth: makeAuth({ status: 'unconfigured' }) })
    expect(await screen.findByText('login page')).toBeInTheDocument()
  })

  it('shows a loader while the session is being restored', () => {
    renderRoutes(routes, { initialEntries: ['/'], auth: makeAuth({ status: 'loading' }) })
    expect(screen.getByRole('status')).toHaveTextContent(/checking your session/i)
  })

  it('lets signed-in users through', async () => {
    renderRoutes(routes, { initialEntries: ['/'] })
    expect(await screen.findByText('home page')).toBeInTheDocument()
  })
})

describe('GuestOnly', () => {
  it('forwards a signed-in user to the safe redirect target', async () => {
    renderRoutes(routes, { initialEntries: ['/login?redirect=%2Fevents%2Fabc%2Fexpenses'] })
    expect(await screen.findByText('private page')).toBeInTheDocument()
  })

  it('ignores an external redirect target', async () => {
    renderRoutes(routes, { initialEntries: ['/login?redirect=https%3A%2F%2Fevil.example'] })
    expect(await screen.findByText('home page')).toBeInTheDocument()
  })
})

describe('RequireEventMember / RequireEventRole', () => {
  it('provides the membership to event pages', async () => {
    vi.mocked(getMyMembership).mockResolvedValue({
      id: 'm1',
      role: 'participant',
      event: { id: EVENT_ID, name: 'Trip' },
    })
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/overview`] })
    expect(await screen.findByText('role:participant')).toBeInTheDocument()
    expect(getMyMembership).toHaveBeenCalledWith(EVENT_ID, TEST_USER.id)
  })

  it('sends non-members to /unauthorized', async () => {
    vi.mocked(getMyMembership).mockResolvedValue(null)
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/overview`] })
    expect(await screen.findByText('unauthorized page')).toBeInTheDocument()
  })

  it('shows an error with retry when the membership cannot be loaded', async () => {
    vi.mocked(getMyMembership).mockRejectedValue({ message: 'TypeError: Failed to fetch' })
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/overview`] })
    expect(await screen.findByRole('alert')).toHaveTextContent(/can't reach the server/i)
    expect(screen.getByTestId('location')).toHaveTextContent(`/events/${EVENT_ID}/overview`)
  })

  it('shows not-found for a malformed event id without querying', async () => {
    renderRoutes(routes, { initialEntries: ['/events/not-a-uuid/overview'] })
    expect(await screen.findByText('Page not found')).toBeInTheDocument()
    expect(getMyMembership).not.toHaveBeenCalled()
  })

  it('blocks organizer-only pages for other roles', async () => {
    vi.mocked(getMyMembership).mockResolvedValue({ id: 'm1', role: 'admin', event: { id: EVENT_ID } })
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/settings`] })
    expect(await screen.findByText('unauthorized page')).toBeInTheDocument()
  })

  it('allows the organizer into organizer-only pages', async () => {
    vi.mocked(getMyMembership).mockResolvedValue({ id: 'm1', role: 'organizer', event: { id: EVENT_ID } })
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/settings`] })
    await waitFor(() => expect(screen.getByText('settings page')).toBeInTheDocument())
  })
})
