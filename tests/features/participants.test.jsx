import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AcceptInvitationPage from '@/pages/participants/AcceptInvitationPage'
import ParticipantsPage from '@/pages/participants/ParticipantsPage'
import { RequireEventMember } from '@/routes/RequireEventMember'
import {
  acceptInvitation,
  addMembers,
  changeMemberRole,
  createInvitation,
  getInvitation,
  getMyMembership,
  leaveEvent,
  listMembers,
  removeMember,
  revokeInvitation,
  transferOwnership,
} from '@/services/member.service'
import { LocationProbe, makeAuth, renderRoutes } from '../test-utils'

vi.mock('@/services/member.service', () => ({
  getMyMembership: vi.fn(),
  listMembers: vi.fn(),
  addMembers: vi.fn(),
  removeMember: vi.fn(),
  leaveEvent: vi.fn(),
  changeMemberRole: vi.fn(),
  transferOwnership: vi.fn(),
  createInvitation: vi.fn(),
  revokeInvitation: vi.fn(),
  getInvitation: vi.fn(),
  acceptInvitation: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const EVENT_ID = '66666666-6666-4666-8666-666666666666'
const TOKEN = 'A'.repeat(21) + '_' + 'b'.repeat(20) + '-'
const EVENT = { id: EVENT_ID, name: 'Ooty Trip', status: 'upcoming', currency: 'INR', start_date: '2099-01-10' }

const ROSTER = [
  {
    id: 'm1',
    user_id: 'u1',
    display_name: 'Test User',
    role: 'organizer',
    status: 'active',
    phone: '+91 90000 00001',
    email: 'me@example.com',
  },
  {
    id: 'm2',
    user_id: 'u2',
    display_name: 'Bob',
    role: 'admin',
    status: 'active',
    phone: '+91 90000 00002',
    email: null,
  },
  {
    id: 'm3',
    user_id: null,
    display_name: 'Priya',
    role: 'participant',
    status: 'invited',
    phone: '+91 98765 43210',
    email: null,
    invitation_id: 'i3',
    invitation_status: 'pending',
    invitation_expires_at: '2099-01-03T10:00:00Z',
  },
  { id: 'm4', user_id: 'u4', display_name: 'Carol', role: 'participant', status: 'active', phone: null, email: null },
  { id: 'm5', user_id: 'u5', display_name: 'Ravi', role: 'participant', status: 'left', phone: null, email: null },
]

function membership(role, id = 'm1') {
  return { id, event_id: EVENT_ID, role, status: 'active', display_name: 'Test User', event: EVENT }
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
      { index: true, element: <p>home page</p> },
      { path: 'invite/:token', element: <AcceptInvitationPage /> },
      { path: 'events/:eventId/dashboard', element: <p>event dashboard page</p> },
      {
        path: 'events/:eventId',
        element: <RequireEventMember />,
        children: [{ path: 'participants', element: <ParticipantsPage /> }],
      },
    ],
  },
]

function openParticipants(role = 'organizer', id = 'm1') {
  vi.mocked(getMyMembership).mockResolvedValue(membership(role, id))
  return renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/participants`] })
}

const list = () => screen.getByRole('list', { name: 'Current participants' })
const rowFor = (name) => within(list()).getByText(name).closest('li')

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listMembers).mockResolvedValue(ROSTER)
})

afterEach(() => {
  delete navigator.contacts
  delete window.ContactsManager
})

describe('ParticipantsPage', () => {
  it('lists current members with role, join state and contact details', async () => {
    openParticipants()
    await screen.findByRole('list', { name: 'Current participants' })
    expect(within(list()).getAllByRole('listitem')).toHaveLength(4)
    expect(screen.getByText('4 in this event · 3 joined with an account')).toBeInTheDocument()
    const priya = rowFor('Priya')
    expect(within(priya).getByText('Not joined yet')).toBeInTheDocument()
    expect(within(priya).getByText('+91 98765 43210')).toBeInTheDocument()
    expect(within(priya).getByText(/Invite link sent · expires 3 Jan 2099/)).toBeInTheDocument()
    expect(within(rowFor('Test User')).getByText('(you)')).toBeInTheDocument()
    expect(screen.queryByText('Ravi')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('switch', { name: /Show former members \(1\)/ }))
    expect(within(screen.getByRole('list', { name: 'Former members' })).getByText('Ravi')).toBeInTheDocument()
  })

  it('searches the roster', async () => {
    openParticipants()
    await screen.findByRole('list', { name: 'Current participants' })
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search participants' }), '98765')
    expect(within(list()).getAllByRole('listitem')).toHaveLength(1)
    expect(within(list()).getByText('Priya')).toBeInTheDocument()
  })

  it('hides management from participants and offers them Leave', async () => {
    vi.mocked(leaveEvent).mockResolvedValue(null)
    openParticipants('participant', 'm4')
    await screen.findByRole('list', { name: 'Current participants' })
    expect(screen.queryByRole('button', { name: 'Add participant' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Actions for Priya' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Invite link/)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Actions for Carol' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Leave event' }))
    const dialog = await screen.findByRole('dialog', { name: 'Leave this event?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Leave event' }))
    await waitFor(() => expect(leaveEvent).toHaveBeenCalledWith(EVENT_ID))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/))
  })

  it('opens "Add participant" straight away from the dashboard link (?add=1), for managers only', async () => {
    vi.mocked(getMyMembership).mockResolvedValue(membership('organizer', 'm1'))
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/participants?add=1`] })
    expect(await screen.findByRole('dialog', { name: /Add participant/i })).toBeInTheDocument()
  })

  it('adds a participant by hand and shows their invite link', async () => {
    vi.mocked(addMembers).mockResolvedValue([{ id: 'm9', display_name: 'Asha' }])
    vi.mocked(createInvitation).mockResolvedValue({
      invitationId: 'i9',
      token: TOKEN,
      expiresAt: '2099-01-08T10:00:00Z',
    })
    openParticipants()
    await screen.findByRole('list', { name: 'Current participants' })
    await userEvent.click(screen.getByRole('button', { name: 'Add participant' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add participant' })

    await userEvent.click(within(dialog).getByRole('button', { name: 'Add participant' }))
    expect(await within(dialog).findByText('Enter their name.')).toBeInTheDocument()
    expect(addMembers).not.toHaveBeenCalled()

    await userEvent.type(within(dialog).getByLabelText(/Name/), 'Asha')
    await userEvent.type(within(dialog).getByLabelText(/Mobile number/), '+91 91234 56789')
    await userEvent.selectOptions(within(dialog).getByLabelText(/Role/), 'admin')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add participant' }))

    await waitFor(() =>
      expect(addMembers).toHaveBeenCalledWith(EVENT_ID, [
        { displayName: 'Asha', phone: '+91 91234 56789', email: '', role: 'admin', invite: true },
      ]),
    )
    expect(createInvitation).toHaveBeenCalledWith('m9')
    const linkDialog = await screen.findByRole('dialog', { name: 'Invite link for Asha' })
    expect(within(linkDialog).getByRole('textbox', { name: 'Link' })).toHaveValue(
      `${window.location.origin}/invite/${TOKEN}`,
    )
    const whatsapp = within(linkDialog).getByRole('link', { name: 'Send on WhatsApp' })
    expect(whatsapp.getAttribute('href')).toContain(encodeURIComponent(`/invite/${TOKEN}`))
    expect(toast.success).toHaveBeenCalledWith('Asha was added.')
  })

  it('shows the server error when adding fails', async () => {
    vi.mocked(addMembers).mockRejectedValue({
      code: 'P0001',
      message: 'Someone called "Priya" is already in this event.',
    })
    openParticipants()
    await screen.findByRole('list', { name: 'Current participants' })
    await userEvent.click(screen.getByRole('button', { name: 'Add participant' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add participant' })
    await userEvent.type(within(dialog).getByLabelText(/Name/), 'Priya')
    await userEvent.click(within(dialog).getByRole('switch', { name: /Create an invite link/ }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add participant' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Someone called "Priya" is already in this event.'))
    expect(createInvitation).not.toHaveBeenCalled()
  })

  it('offers only participant-level actions to admins', async () => {
    openParticipants('admin', 'm2')
    await screen.findByRole('list', { name: 'Current participants' })
    expect(screen.queryByLabelText(/Role/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Actions for Test User' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Carol' }))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Remove from event'])
  })

  it('changes roles, creates and cancels links, removes and hands over (organizer)', async () => {
    vi.mocked(changeMemberRole).mockResolvedValue({})
    vi.mocked(revokeInvitation).mockResolvedValue(null)
    vi.mocked(createInvitation).mockResolvedValue({
      invitationId: 'i10',
      token: TOKEN,
      expiresAt: '2099-01-08T10:00:00Z',
    })
    vi.mocked(removeMember).mockResolvedValue({})
    vi.mocked(transferOwnership).mockResolvedValue({})
    openParticipants()
    await screen.findByRole('list', { name: 'Current participants' })

    await userEvent.click(screen.getByRole('button', { name: 'Actions for Carol' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Make admin' }))
    await waitFor(() => expect(changeMemberRole).toHaveBeenCalledWith('m4', 'admin'))

    await userEvent.click(screen.getByRole('button', { name: 'Actions for Priya' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Cancel invite link' }))
    await waitFor(() => expect(revokeInvitation).toHaveBeenCalledWith('i3'))

    await userEvent.click(screen.getByRole('button', { name: 'Actions for Priya' }))
    expect(screen.queryByRole('menuitem', { name: 'Make organizer' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Get a new invite link' }))
    expect(await screen.findByRole('dialog', { name: 'Invite link for Priya' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))

    await userEvent.click(screen.getByRole('button', { name: 'Actions for Carol' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove from event' }))
    let dialog = await screen.findByRole('dialog', { name: 'Remove Carol?' })
    expect(removeMember).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(removeMember).toHaveBeenCalledWith('m4'))

    await userEvent.click(screen.getByRole('button', { name: 'Actions for Bob' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Make organizer' }))
    dialog = await screen.findByRole('dialog', { name: 'Make Bob the organizer?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Make organizer' }))
    await waitFor(() => expect(transferOwnership).toHaveBeenCalledWith('m2'))
  })

  it('reviews picked contacts before adding them', async () => {
    window.ContactsManager = function ContactsManager() {}
    navigator.contacts = {
      getProperties: vi.fn().mockResolvedValue(['name', 'tel', 'email']),
      select: vi.fn().mockResolvedValue([
        { name: ['Priya'], tel: ['+91 99999 99999'], email: [] },
        { name: ['Kiran'], tel: ['+91 88888 88888'], email: [] },
      ]),
    }
    vi.mocked(addMembers).mockResolvedValue([{ id: 'm11', display_name: 'Kiran' }])
    openParticipants()
    await screen.findByRole('list', { name: 'Current participants' })
    await userEvent.click(screen.getByRole('button', { name: 'From contacts' }))
    const dialog = await screen.findByRole('dialog', { name: 'Review contacts' })
    expect(navigator.contacts.select).toHaveBeenCalledWith(['name', 'tel', 'email'], { multiple: true })

    await userEvent.click(within(dialog).getByRole('button', { name: 'Add 2 people' }))
    expect(within(dialog).getByText('Someone with this name is already in the event.')).toBeInTheDocument()
    expect(addMembers).not.toHaveBeenCalled()

    await userEvent.click(within(dialog).getAllByRole('button', { name: "Don't add" })[0])
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add 1 person' }))
    await waitFor(() =>
      expect(addMembers).toHaveBeenCalledWith(EVENT_ID, [
        { displayName: 'Kiran', phone: '+918888888888', email: '', role: 'participant' },
      ]),
    )
    expect(toast.success).toHaveBeenCalledWith('Kiran was added.')
  })

  it('hides the contacts option where the browser has no Contact Picker', async () => {
    openParticipants()
    await screen.findByRole('list', { name: 'Current participants' })
    expect(screen.queryByRole('button', { name: 'From contacts' })).not.toBeInTheDocument()
  })
})

describe('AcceptInvitationPage', () => {
  const INVITE = {
    status: 'pending',
    event_id: EVENT_ID,
    event_name: 'Ooty Trip',
    event_type: 'travel',
    location: 'Ooty',
    start_date: '2099-01-10',
    end_date: '2099-01-14',
    member_name: 'Priya',
    role: 'participant',
    invited_by_name: 'Test User',
    expires_at: '2099-01-03T10:00:00Z',
    already_member: false,
    accepted_by_me: false,
  }

  it('asks signed-out visitors to sign in and come back', () => {
    renderRoutes(routes, { initialEntries: [`/invite/${TOKEN}`], auth: makeAuth({ status: 'unauthenticated' }) })
    expect(screen.getByRole('link', { name: 'Sign in to accept' })).toHaveAttribute(
      'href',
      `/login?redirect=${encodeURIComponent(`/invite/${TOKEN}`)}`,
    )
    expect(getInvitation).not.toHaveBeenCalled()
  })

  it('rejects malformed links without asking the server', () => {
    renderRoutes(routes, { initialEntries: ['/invite/short'] })
    expect(screen.getByRole('heading', { name: "This invitation link isn't valid" })).toBeInTheDocument()
    expect(getInvitation).not.toHaveBeenCalled()
  })

  it('shows what the invitation is for and joins the event', async () => {
    vi.mocked(getInvitation).mockResolvedValue(INVITE)
    vi.mocked(acceptInvitation).mockResolvedValue(EVENT_ID)
    renderRoutes(routes, { initialEntries: [`/invite/${TOKEN}`] })
    expect(await screen.findByRole('heading', { name: 'Join Ooty Trip' })).toBeInTheDocument()
    expect(screen.getByText('Test User invited you to this event.')).toBeInTheDocument()
    expect(screen.getByText('Priya')).toBeInTheDocument()
    expect(screen.getByText('10 Jan 2099 – 14 Jan 2099')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Join event' }))
    await waitFor(() => expect(acceptInvitation).toHaveBeenCalledWith(TOKEN))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(`/events/${EVENT_ID}/dashboard`))
    expect(toast.success).toHaveBeenCalledWith('Welcome to Ooty Trip!')
  })

  it.each([
    [null, "This invitation link isn't valid"],
    [{ ...INVITE, status: 'expired' }, 'This invitation has expired'],
    [{ ...INVITE, status: 'revoked' }, 'This invitation was cancelled'],
    [{ ...INVITE, status: 'accepted' }, 'This invitation has already been used'],
    [{ ...INVITE, already_member: true }, "You're already in Ooty Trip"],
    [{ ...INVITE, status: 'accepted', already_member: true, accepted_by_me: true }, "You're in Ooty Trip"],
  ])('explains a link that cannot be used (%#)', async (data, heading) => {
    vi.mocked(getInvitation).mockResolvedValue(data)
    renderRoutes(routes, { initialEntries: [`/invite/${TOKEN}`] })
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Join event' })).not.toBeInTheDocument()
  })

  it('shows the error when joining fails', async () => {
    vi.mocked(getInvitation).mockResolvedValue(INVITE)
    vi.mocked(acceptInvitation).mockRejectedValue({
      code: 'P0001',
      message: 'This invitation has expired. Ask the organizer for a new link.',
    })
    renderRoutes(routes, { initialEntries: [`/invite/${TOKEN}`] })
    await userEvent.click(await screen.findByRole('button', { name: 'Join event' }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('This invitation has expired. Ask the organizer for a new link.'),
    )
    expect(screen.getByTestId('location')).toHaveTextContent(`/invite/${TOKEN}`)
  })
})
