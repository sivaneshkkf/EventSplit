import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LoginPage from '@/pages/auth/LoginPage'
import VerifyEmailPage from '@/pages/auth/VerifyEmailPage'
import AllEventsPage from '@/pages/events/AllEventsPage'
import AcceptInvitationPage from '@/pages/participants/AcceptInvitationPage'
import { GuestOnly } from '@/routes/GuestOnly'
import { listMyEvents } from '@/services/event.service'
import { acceptInvitation, getInvitation } from '@/services/member.service'
import { pendingInvite, rememberInvite } from '@/utils/pendingInvite'
import { LocationProbe, makeAuth, renderRoutes } from '../test-utils'

vi.mock('@/services/member.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getInvitation: vi.fn(),
  acceptInvitation: vi.fn(),
}))
vi.mock('@/services/event.service', async (importOriginal) => ({ ...(await importOriginal()), listMyEvents: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const TOKEN = 'k'.repeat(43)
const EVENT_ID = '22222222-2222-4222-8222-222222222222'
const INVITE = {
  status: 'pending',
  event_id: EVENT_ID,
  event_name: 'Ooty Trip',
  event_type: 'travel',
  member_name: 'Priya',
  role: 'participant',
  invited_by_name: 'Test User',
  expires_at: '2099-01-03T10:00:00Z',
  already_member: false,
  accepted_by_me: false,
}
const signedOut = () => makeAuth({ status: 'unauthenticated' })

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
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'verify-email', element: <VerifyEmailPage /> },
        ],
      },
      { path: 'invite/:token', element: <AcceptInvitationPage /> },
      { index: true, element: <AllEventsPage /> },
      { path: 'events/:eventId/overview', element: <p>event overview</p> },
    ],
  },
]
const place = () => screen.getByTestId('location').textContent

beforeEach(() => {
  vi.mocked(getInvitation).mockReset().mockResolvedValue(INVITE)
  vi.mocked(acceptInvitation).mockReset().mockResolvedValue(EVENT_ID)
  vi.mocked(listMyEvents).mockReset().mockResolvedValue([])
})

describe('an invited person never loses the invitation', () => {
  it('remembers the link, and a later plain sign-in leads back to it and into the event', async () => {
    const first = renderRoutes(routes, { initialEntries: [`/invite/${TOKEN}`], auth: signedOut() })
    expect(screen.getByRole('link', { name: 'Create an account' })).toBeInTheDocument()
    expect(pendingInvite()).toBe(TOKEN)
    first.unmount()

    // The address was lost (a new tab, a wrong email link): they just sign in.
    renderRoutes(routes, { initialEntries: ['/login'] })
    expect(await screen.findByRole('heading', { name: 'Join Ooty Trip' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Join event' }))
    expect(await screen.findByText('event overview')).toBeInTheDocument()
    expect(acceptInvitation).toHaveBeenCalledWith(TOKEN)
    expect(pendingInvite()).toBeNull()
  })

  it('"Check your email" says what comes next and keeps the invitation on the way back to sign in', () => {
    renderRoutes(routes, {
      initialEntries: [
        { pathname: '/verify-email', state: { email: 'p@example.com', redirectPath: `/invite/${TOKEN}` } },
      ],
      auth: signedOut(),
    })
    expect(screen.getByText(/Your invitation opens next, where you tap Join event/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute(
      'href',
      `/login?redirect=${encodeURIComponent(`/invite/${TOKEN}`)}`,
    )
  })

  it('forgets a link that can no longer be used', async () => {
    vi.mocked(getInvitation).mockResolvedValue({ ...INVITE, status: 'revoked' })
    rememberInvite(TOKEN)
    renderRoutes(routes, { initialEntries: [`/invite/${TOKEN}`] })
    expect(await screen.findByRole('heading', { name: 'This invitation was cancelled' })).toBeInTheDocument()
    await waitFor(() => expect(pendingInvite()).toBeNull())
  })
})

describe('the landing page for someone who was invited', () => {
  it('shows the waiting invitation, opens it, and "Not now" keeps it', async () => {
    rememberInvite(TOKEN)
    renderRoutes(routes, { initialEntries: ['/'] })
    const card = await screen.findByRole('region', { name: 'Invitation' })
    expect(within(card).getByRole('heading', { name: "You're invited to Ooty Trip" })).toBeInTheDocument()
    expect(card).toHaveTextContent('Join as Priya')
    await userEvent.click(within(card).getByRole('link', { name: 'View invitation' }))
    await userEvent.click(await screen.findByRole('link', { name: 'Not now' }))
    expect(await screen.findByRole('region', { name: 'Invitation' })).toBeInTheDocument()
  })

  it('can be dismissed', async () => {
    rememberInvite(TOKEN)
    renderRoutes(routes, { initialEntries: ['/'] })
    await userEvent.click(await screen.findByRole('button', { name: 'Dismiss invitation' }))
    expect(screen.queryByRole('region', { name: 'Invitation' })).not.toBeInTheDocument()
    expect(pendingInvite()).toBeNull()
  })

  it('shows nothing for an invitation that was already used', async () => {
    vi.mocked(getInvitation).mockResolvedValue({ ...INVITE, status: 'accepted', already_member: true })
    rememberInvite(TOKEN)
    renderRoutes(routes, { initialEntries: ['/'] })
    await waitFor(() => expect(pendingInvite()).toBeNull())
    expect(screen.queryByRole('region', { name: 'Invitation' })).not.toBeInTheDocument()
  })

  it('still leads to the invitation when it cannot be checked', async () => {
    vi.mocked(getInvitation).mockRejectedValue(new Error('Failed to fetch'))
    rememberInvite(TOKEN)
    renderRoutes(routes, { initialEntries: ['/'] })
    const card = await screen.findByRole('region', { name: 'Invitation' })
    expect(card).toHaveTextContent('You have an invitation')
    expect(within(card).getByRole('link', { name: 'View invitation' })).toHaveAttribute('href', `/invite/${TOKEN}`)
  })

  it('offers "Join with a link" when there are no events, and takes a whole pasted message', async () => {
    const user = userEvent.setup()
    renderRoutes(routes, { initialEntries: ['/'] })
    await user.click(await screen.findByRole('button', { name: 'Join with a link' }))
    const field = screen.getByRole('textbox', { name: 'Invite link' })
    await user.click(screen.getByRole('button', { name: 'Open invitation' }))
    expect(screen.getByText('Paste your link.')).toBeInTheDocument()
    await user.click(field)
    await user.paste('https://eventsplitkkf.vercel.app/events')
    await user.click(screen.getByRole('button', { name: 'Open invitation' }))
    expect(screen.getByText(/isn't a full invite link/)).toBeInTheDocument()
    await user.clear(field)
    await user.paste(`You're invited to “Ooty Trip”. Join here: https://eventsplitkkf.vercel.app/invite/${TOKEN}`)
    await user.click(screen.getByRole('button', { name: 'Open invitation' }))
    expect(await screen.findByRole('heading', { name: 'Join Ooty Trip' })).toBeInTheDocument()
    expect(place()).toBe(`/invite/${TOKEN}`)
  })
})
