import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LoginPage from '@/pages/auth/LoginPage'
import AllEventsPage from '@/pages/events/AllEventsPage'
import JoinEventPage from '@/pages/participants/JoinEventPage'
import ParticipantsPage from '@/pages/participants/ParticipantsPage'
import { GuestOnly } from '@/routes/GuestOnly'
import { RequireEventMember } from '@/routes/RequireEventMember'
import { getCollection } from '@/services/collection.service'
import { listMyEvents } from '@/services/event.service'
import { listExpenses } from '@/services/expense.service'
import {
  approveJoinRequests,
  cancelJoinRequest,
  createEventJoinLink,
  disableEventJoinLink,
  getEventJoinLink,
  getJoinLink,
  listJoinRequests,
  rejectJoinRequest,
  requestToJoin,
} from '@/services/join.service'
import { getMyMembership, listMembers } from '@/services/member.service'
import { getBalances } from '@/services/settlement.service'
import { pendingInvite, pendingInviteLink, rememberInvite } from '@/utils/pendingInvite'
import { LocationProbe, makeAuth, renderRoutes } from '../test-utils'

vi.mock('@/services/join.service', () => ({
  getEventJoinLink: vi.fn(),
  createEventJoinLink: vi.fn(),
  disableEventJoinLink: vi.fn(),
  listJoinRequests: vi.fn(),
  approveJoinRequests: vi.fn(),
  rejectJoinRequest: vi.fn(),
  getJoinLink: vi.fn(),
  requestToJoin: vi.fn(),
  cancelJoinRequest: vi.fn(),
}))
vi.mock('@/services/member.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getMyMembership: vi.fn(),
  listMembers: vi.fn(),
}))
vi.mock('@/services/collection.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getCollection: vi.fn(),
}))
vi.mock('@/services/expense.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listExpenses: vi.fn(),
}))
vi.mock('@/services/settlement.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getBalances: vi.fn(),
}))
vi.mock('@/services/event.service', async (importOriginal) => ({ ...(await importOriginal()), listMyEvents: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))

const TOKEN = 'j'.repeat(43)
const EVENT_ID = '22222222-2222-4222-8222-222222222222'
const EVENT = { id: EVENT_ID, name: 'Ooty Trip', status: 'active', currency: 'INR', start_date: '2099-01-10' }
const PAGE = {
  status: 'open',
  event_id: EVENT_ID,
  event_name: 'Ooty Trip',
  event_type: 'travel',
  organizer_name: 'Siva',
  already_member: false,
  request: null,
  people: [
    { id: 'm3', name: 'Arun' },
    { id: 'm4', name: 'Priya' },
  ],
}
const waitingAs = (name, id = 'm4') => ({
  ...PAGE,
  request: { id: 'r1', status: 'pending', member_id: id, member_name: name, created_at: '2026-12-24T10:00:00Z' },
})
const REQUESTS = [
  { id: 'r1', member_id: 'm3', member_name: 'Arun', member_role: 'participant', requester_name: 'Arun P', requester_email: 'arun@example.com', created_at: '2026-12-24T10:00:00Z' }, // prettier-ignore
  { id: 'r2', member_id: 'm4', member_name: 'Priya', member_role: 'participant', requester_name: 'Priya V', requester_email: 'priya@example.com', created_at: '2026-12-24T10:05:00Z' }, // prettier-ignore
]
const ROSTER = [
  { id: 'm1', user_id: 'u1', display_name: 'Siva', role: 'organizer', status: 'active' },
  { id: 'm3', user_id: null, display_name: 'Arun', role: 'participant', status: 'invited' },
  { id: 'm4', user_id: null, display_name: 'Priya', role: 'participant', status: 'invited' },
]

const routes = [
  {
    element: (
      <>
        <Outlet />
        <LocationProbe />
      </>
    ),
    children: [
      { element: <GuestOnly />, children: [{ path: 'login', element: <LoginPage /> }] },
      { path: 'join/:token', element: <JoinEventPage /> },
      { index: true, element: <AllEventsPage /> },
      {
        path: 'events/:eventId',
        element: <RequireEventMember />,
        children: [{ path: 'participants', element: <ParticipantsPage /> }],
      },
      { path: 'events/:eventId/overview', element: <p>event overview</p> },
    ],
  },
]
const openLink = (options) => renderRoutes(routes, { initialEntries: [`/join/${TOKEN}`], ...options })

function openParticipants(role = 'organizer') {
  vi.mocked(getMyMembership).mockResolvedValue({ id: 'm1', event_id: EVENT_ID, role, status: 'active', event: EVENT })
  return renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/participants`] })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getJoinLink).mockResolvedValue(PAGE)
  vi.mocked(requestToJoin).mockResolvedValue('r1')
  vi.mocked(cancelJoinRequest).mockResolvedValue(undefined)
  vi.mocked(getEventJoinLink).mockResolvedValue(null)
  vi.mocked(listJoinRequests).mockResolvedValue([])
  vi.mocked(listMembers).mockResolvedValue(ROSTER)
  vi.mocked(listMyEvents).mockResolvedValue([])
  vi.mocked(getCollection).mockResolvedValue(null)
  vi.mocked(listExpenses).mockResolvedValue([])
  vi.mocked(getBalances).mockResolvedValue([])
})

describe('opening the link for everyone', () => {
  it('asks a signed-out person to sign in and brings them back to choose their name', async () => {
    const first = openLink({ auth: makeAuth({ status: 'unauthenticated' }) })
    expect(screen.getByText(/come back here and choose your name/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      `/register?redirect=${encodeURIComponent(`/join/${TOKEN}`)}`,
    )
    expect(pendingInviteLink()).toEqual({ token: TOKEN, shared: true })
    expect(getJoinLink).not.toHaveBeenCalled()
    first.unmount()

    renderRoutes(routes, { initialEntries: ['/login'] })
    expect(await screen.findByRole('heading', { name: 'Join Ooty Trip' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(`/join/${TOKEN}`)
  })

  it('lets you choose your name, then waits for approval', async () => {
    openLink()
    const ask = await screen.findByRole('button', { name: 'Choose your name' })
    expect(ask).toBeDisabled()
    await userEvent.click(screen.getByRole('radio', { name: 'Priya' }))
    vi.mocked(getJoinLink).mockResolvedValue(waitingAs('Priya'))
    await userEvent.click(screen.getByRole('button', { name: 'Ask to join as Priya' }))
    expect(requestToJoin).toHaveBeenCalledWith(TOKEN, 'm4')
    expect(await screen.findByRole('heading', { name: 'Waiting for approval' })).toBeInTheDocument()
    expect(screen.getByText(/Siva or an admin has to approve it/)).toBeInTheDocument()
    expect(pendingInvite()).toBe(TOKEN)

    // Not answered yet, then approved.
    await userEvent.click(screen.getByRole('button', { name: 'Check now' }))
    expect(toast.info).toHaveBeenCalledWith('Not approved yet.')
    vi.mocked(getJoinLink).mockResolvedValue({ ...PAGE, already_member: true, people: [] })
    await userEvent.click(screen.getByRole('button', { name: 'Check now' }))
    expect(await screen.findByRole('heading', { name: "You're in Ooty Trip" })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the event' })).toHaveAttribute('href', `/events/${EVENT_ID}/overview`)
    expect(pendingInvite()).toBeNull()
  })

  it('chooses the name that matches your account for you', async () => {
    openLink({ auth: makeAuth({ user: { id: 'u9', user_metadata: { full_name: 'Priya Venkat' } } }) })
    expect(await screen.findByRole('button', { name: 'Ask to join as Priya' })).toBeEnabled()
    expect(screen.getByRole('radio', { name: 'Priya' })).toBeChecked()
  })

  it('while waiting, you can choose another name, go back, or withdraw', async () => {
    vi.mocked(getJoinLink).mockResolvedValue(waitingAs('Priya'))
    openLink()
    await userEvent.click(await screen.findByRole('button', { name: 'Choose another name' }))
    expect(screen.getByRole('button', { name: 'Ask to join as Priya' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Keep my request' }))
    await userEvent.click(screen.getByRole('button', { name: 'Choose another name' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Arun' }))
    vi.mocked(getJoinLink).mockResolvedValue(waitingAs('Arun', 'm3'))
    await userEvent.click(screen.getByRole('button', { name: 'Ask to join as Arun' }))
    expect(await screen.findByText('You asked to join Ooty Trip as Arun.')).toBeInTheDocument()
    vi.mocked(getJoinLink).mockResolvedValue({
      ...PAGE,
      request: { ...waitingAs('Arun').request, status: 'cancelled' },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Withdraw my request' }))
    expect(cancelJoinRequest).toHaveBeenCalledWith('r1')
    expect(await screen.findByRole('heading', { name: 'Join Ooty Trip' })).toBeInTheDocument()
  })

  it('says when a request was declined, without choosing that name again', async () => {
    vi.mocked(getJoinLink).mockResolvedValue({
      ...PAGE,
      request: { id: 'r1', status: 'rejected', member_id: 'm4', member_name: 'Priya' },
    })
    openLink()
    expect(await screen.findByText(/wasn't approved/)).toHaveTextContent(
      "Your request to join as Priya wasn't approved. Choose your own name, or ask Siva.",
    )
    expect(screen.getByRole('radio', { name: 'Priya' })).not.toBeChecked()
  })

  it.each([
    [null, "This link isn't valid"],
    [{ ...PAGE, status: 'off', people: [] }, 'This link was turned off'],
    [{ ...PAGE, status: 'closed', people: [] }, 'Ooty Trip is closed'],
  ])('explains a link that leads nowhere (%#)', async (data, heading) => {
    vi.mocked(getJoinLink).mockResolvedValue(data)
    openLink()
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
    await waitFor(() => expect(pendingInvite()).toBeNull())
  })

  it('shows what went wrong, and says when every name is taken', async () => {
    vi.mocked(requestToJoin).mockRejectedValue({
      code: 'P0001',
      message: "That name isn't available any more. Choose your name again.",
    })
    openLink()
    await userEvent.click(await screen.findByRole('radio', { name: 'Priya' }))
    vi.mocked(getJoinLink).mockResolvedValue({ ...PAGE, people: [] })
    await userEvent.click(screen.getByRole('button', { name: 'Ask to join as Priya' }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("That name isn't available any more. Choose your name again."),
    )
    expect(await screen.findByText(/no name left to choose. Ask Siva to add you/)).toBeInTheDocument()
  })

  it('can be tried again when it does not load', async () => {
    vi.mocked(getJoinLink).mockRejectedValueOnce(new Error('Failed to fetch'))
    openLink()
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Join Ooty Trip' })).toBeInTheDocument()
  })

  it('shows the waiting request on the landing page', async () => {
    vi.mocked(getJoinLink).mockResolvedValue(waitingAs('Priya'))
    rememberInvite(TOKEN, { shared: true })
    renderRoutes(routes, { initialEntries: ['/'] })
    const card = await screen.findByRole('region', { name: 'Invitation' })
    expect(within(card).getByRole('heading', { name: 'Waiting to join Ooty Trip' })).toBeInTheDocument()
    expect(card).toHaveTextContent('You asked to join as Priya. The event shows here once Siva approves it.')
    await userEvent.click(within(card).getByRole('link', { name: 'View request' }))
    expect(screen.getByTestId('location')).toHaveTextContent(`/join/${TOKEN}`)
  })
})

describe('the organizer', () => {
  it('makes the link, shares it, replaces it and turns it off', async () => {
    vi.mocked(createEventJoinLink).mockResolvedValue({
      token: TOKEN,
      created_at: '2026-12-24T10:00:00Z',
      created_by_name: 'Siva',
    })
    vi.mocked(disableEventJoinLink).mockResolvedValue(undefined)
    openParticipants()
    await userEvent.click(await screen.findByRole('button', { name: 'One link for all' }))
    const dialog = screen.getByRole('dialog', { name: 'One link for all' })
    expect(await within(dialog).findByText('You approve them here, on the Participants page.')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create the link' }))
    expect(await within(dialog).findByLabelText('Link')).toHaveValue(`${window.location.origin}/join/${TOKEN}`)
    const whatsapp = within(dialog).getByRole('link', { name: 'Send on WhatsApp' })
    expect(decodeURIComponent(whatsapp.getAttribute('href'))).toContain(`/join/${TOKEN}`)

    await userEvent.click(within(dialog).getByRole('button', { name: 'New link' }))
    expect(within(dialog).getByText(/The link you already sent stops working/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(createEventJoinLink).toHaveBeenCalledTimes(1)

    vi.mocked(getEventJoinLink).mockResolvedValue(null)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn off' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn off the link' }))
    expect(disableEventJoinLink).toHaveBeenCalledWith(EVENT_ID)
    expect(await within(dialog).findByRole('button', { name: 'Create the link' })).toBeInTheDocument()
  })

  it('sees who asks to join, and lets them in one by one or together', async () => {
    vi.mocked(listJoinRequests).mockResolvedValue(REQUESTS)
    vi.mocked(approveJoinRequests).mockResolvedValue(1)
    openParticipants()
    const card = await screen.findByRole('region', { name: 'Requests to join' })
    expect(card).toHaveTextContent('2 people ask to join')
    expect(card).toHaveTextContent('Arun P as Arun')
    expect(card).toHaveTextContent('arun@example.com')
    await userEvent.click(within(card).getByRole('button', { name: 'Approve Arun P as Arun' }))
    expect(approveJoinRequests).toHaveBeenLastCalledWith(EVENT_ID, ['r1'])
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Arun is in the event.', undefined))
    expect(listMembers.mock.calls.length).toBeGreaterThan(1)

    vi.mocked(listJoinRequests).mockResolvedValue([])
    await userEvent.click(within(card).getByRole('button', { name: 'Approve all' }))
    expect(approveJoinRequests).toHaveBeenLastCalledWith(EVENT_ID, ['r1', 'r2'])
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('1 person is in the event.', {
        description: '1 had already been answered or withdrawn.',
      }),
    )
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Requests to join' })).not.toBeInTheDocument())
  })

  it('declines after asking, and handles two people with one name by hand', async () => {
    vi.mocked(listJoinRequests).mockResolvedValue([
      ...REQUESTS,
      { ...REQUESTS[0], id: 'r3', requester_name: 'Someone Else', requester_email: 'x@example.com' },
    ])
    vi.mocked(rejectJoinRequest).mockResolvedValue(undefined)
    openParticipants()
    const card = await screen.findByRole('region', { name: 'Requests to join' })
    expect(within(card).getAllByText('Someone else chose this name too')).toHaveLength(2)
    expect(within(card).queryByRole('button', { name: /^Approve (all|\d)/ })).not.toBeInTheDocument()
    await userEvent.click(within(card).getByRole('button', { name: 'Decline Someone Else as Arun' }))
    const dialog = screen.getByRole('dialog', { name: 'Decline Someone Else?' })
    expect(rejectJoinRequest).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Decline' }))
    expect(rejectJoinRequest).toHaveBeenCalledWith('r3')
  })

  it('folds a long queue', async () => {
    vi.mocked(listJoinRequests).mockResolvedValue(
      Array.from({ length: 9 }, (_, i) => ({ ...REQUESTS[0], id: `q${i}`, member_id: `p${i}`, member_name: `P${i}` })),
    )
    openParticipants()
    const card = await screen.findByRole('region', { name: 'Requests to join' })
    expect(within(card).getAllByRole('listitem')).toHaveLength(5)
    expect(within(card).getByRole('button', { name: 'Approve all' })).toBeInTheDocument()
    await userEvent.click(within(card).getByRole('button', { name: 'Show 4 more' }))
    expect(within(card).getAllByRole('listitem')).toHaveLength(9)
  })

  it('an admin cannot let someone in as an admin; a participant sees none of this', async () => {
    vi.mocked(listJoinRequests).mockResolvedValue([{ ...REQUESTS[0], member_role: 'admin' }])
    const admin = openParticipants('admin')
    expect(await screen.findByRole('button', { name: 'Approve Arun P as Arun' })).toBeDisabled()
    expect(screen.getByText('Only the organizer can approve an admin.')).toBeInTheDocument()
    admin.unmount()

    vi.mocked(listJoinRequests).mockClear()
    openParticipants('participant')
    expect(await screen.findByRole('table', { name: 'Current participants' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'One link for all' })).not.toBeInTheDocument()
    expect(listJoinRequests).not.toHaveBeenCalled()
  })
})
