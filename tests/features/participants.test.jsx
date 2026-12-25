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
  updateMember,
} from '@/services/member.service'
import { getCollection, getMemberHistory } from '@/services/collection.service'
import { listExpenses } from '@/services/expense.service'
import { getBalances } from '@/services/settlement.service'
import { LocationProbe, makeAuth, renderRoutes } from '../test-utils'

vi.mock('@/services/join.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listJoinRequests: vi.fn().mockResolvedValue([]),
}))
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
  updateMember: vi.fn(),
}))
vi.mock('@/services/collection.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getCollection: vi.fn(),
  getMemberHistory: vi.fn(),
}))
vi.mock('@/services/expense.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listExpenses: vi.fn(),
}))
vi.mock('@/services/settlement.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getBalances: vi.fn(),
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
      { path: 'events/:eventId/overview', element: <p>event overview page</p> },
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
  window.localStorage.clear()
  // Most tests read the card list; the page itself opens as a table.
  window.localStorage.setItem('eventsplit.membersView', 'list')
  vi.mocked(listMembers).mockResolvedValue(ROSTER)
  vi.mocked(getCollection).mockResolvedValue({ settings: null, fund: null, members: [] })
  vi.mocked(listExpenses).mockResolvedValue([])
  vi.mocked(getBalances).mockResolvedValue([])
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

    // "Show former members" sits behind the Filters button.
    expect(screen.queryByRole('switch', { name: /Show former members/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }))
    await userEvent.click(screen.getByRole('switch', { name: /Show former members \(1\)/ }))
    expect(within(screen.getByRole('list', { name: 'Former members' })).getByText('Ravi')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Filters (1 on)' })).toBeInTheDocument()
  })

  it('shows how much each person has paid into the collection, in the table too', async () => {
    window.localStorage.setItem('eventsplit.membersView', 'table')
    vi.mocked(getCollection).mockResolvedValue({
      settings: { enabled: true, status: 'active', defaultPaise: 400000 },
      fund: { balancePaise: 500000 },
      members: [
        { memberId: 'm1', name: 'Test User', expectedPaise: 400000, receivedPaise: 400000 },
        { memberId: 'm2', name: 'Bob', expectedPaise: 400000, receivedPaise: 100000 },
        { memberId: 'm4', name: 'Carol', expectedPaise: 400000, receivedPaise: 0 },
      ],
    })
    openParticipants()
    const table = await screen.findByRole('table', { name: 'Current participants' })
    const headers = () => within(table).getAllByRole('columnheader')
    const cell = (name, header) => {
      const at = headers().findIndex((h) => h.textContent === header)
      return within(table).getByRole('button', { name }).closest('tr').cells[at]
    }
    await waitFor(() => expect(headers().map((h) => h.textContent)).toContain('Payment'))
    expect(cell('Bob', 'Payment')).toHaveTextContent(/^Partial$/)
    expect(cell('Bob', 'Collected')).toHaveTextContent(/^₹1,000.00 of ₹4,000.00/)
    expect(cell(/^Test User/, 'Payment')).toHaveTextContent(/^Paid$/)
    expect(cell(/^Test User/, 'Collected')).toHaveTextContent(/^₹4,000.00 of ₹4,000.00/)
    expect(cell('Carol', 'Payment')).toHaveTextContent(/^Pending$/)
    expect(cell('Carol', 'Collected')).toHaveTextContent(/^₹0.00 of ₹4,000.00/)
    // Both are real columns on a phone too (from 320px of table); role and status waits for a wide one.
    const shownFrom = (header) =>
      headers()
        .find((h) => h.textContent === header)
        .className.match(/@(\w+):table-cell/)?.[1]
    expect(['Participant', 'Collected', 'Payment', 'Role and status', 'Actions'].map(shownFrom)).toEqual([
      undefined,
      undefined,
      'xs',
      '2xl',
      undefined,
    ])
    // The name cell says who hasn't joined instead; the invite link is in their details.
    expect(cell('Priya', 'Participant')).toHaveTextContent('Not joined')
    await userEvent.click(within(table).getByRole('button', { name: 'Priya' }))
    const details = await screen.findByRole('dialog', { name: 'Priya' })
    expect(details).toHaveTextContent('Not joined yet')
    expect(details).toHaveTextContent('+91 98765 43210')
    expect(details).toHaveTextContent(/invite link/i)
  })

  it('leaves shares and balances to the Split page: not in the list, the table or the details', async () => {
    const user = userEvent.setup()
    vi.mocked(getCollection).mockResolvedValue({
      settings: { enabled: true, status: 'active', defaultPaise: 400000 },
      fund: { balancePaise: 100000 },
      members: [{ memberId: 'm2', name: 'Bob', expectedPaise: 400000, receivedPaise: 100000 }],
    })
    vi.mocked(getBalances).mockResolvedValue([
      {
        memberId: 'm2',
        name: 'Bob',
        status: 'active',
        contributedPaise: 100000,
        paidPaise: 70000,
        sharePaise: 333300,
        netPaise: -163300,
      },
    ])
    const splitAmounts = /\bShare\b|3,333\.00|1,633\.00|Owes|Gets back|Settled|\bNet\b/
    openParticipants()
    await screen.findByRole('list', { name: 'Current participants' })
    await waitFor(() => expect(rowFor('Bob')).toHaveTextContent('Contributed ₹1,000.00'))
    expect(list()).not.toHaveTextContent(splitAmounts)

    await user.click(screen.getByRole('radio', { name: 'Table' }))
    const table = screen.getByRole('table', { name: 'Current participants' })
    expect(within(table).getByRole('button', { name: 'Bob' }).closest('tr')).toHaveTextContent('₹1,000.00 of ₹4,000.00')
    expect(table).not.toHaveTextContent(splitAmounts)

    await user.click(within(table).getByRole('button', { name: 'Bob' }))
    const details = await screen.findByRole('dialog', { name: 'Bob' })
    await waitFor(() => expect(details).toHaveTextContent('Paid personally₹700.00'))
    expect(details).toHaveTextContent('Total contributed₹1,000.00')
    expect(details).not.toHaveTextContent(splitAmounts)
  })

  it('opens as a table, switches to the list, and remembers the choice on this device', async () => {
    const user = userEvent.setup()
    window.localStorage.clear()
    const first = openParticipants()
    const table = await screen.findByRole('table', { name: 'Current participants' })
    expect(screen.getByRole('radio', { name: 'Table' })).toBeChecked()
    expect(screen.queryByRole('list', { name: 'Current participants' })).not.toBeInTheDocument()
    expect(within(table).getAllByRole('row').slice(1)).toHaveLength(4)
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent)
    expect(headers).toEqual(['Participant', 'Role and status', 'Actions'])
    const priya = within(table).getByRole('button', { name: 'Priya' }).closest('tr')
    expect(within(priya).getAllByText('Not joined yet').length).toBeGreaterThan(0)
    expect(within(priya).getByText('+91 98765 43210')).toBeInTheDocument()

    // The same actions work from the table.
    await user.click(within(priya).getByRole('button', { name: 'Actions for Priya' }))
    await user.click(screen.getByRole('menuitem', { name: 'View details' }))
    const details = await screen.findByRole('dialog', { name: 'Priya' })
    await user.click(within(details).getAllByRole('button', { name: 'Close' })[0])

    await user.click(screen.getByRole('radio', { name: 'List' }))
    expect(list()).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(window.localStorage.getItem('eventsplit.membersView')).toBe('list')
    first.unmount()

    // Opening the page again keeps the list.
    openParticipants()
    expect(await screen.findByRole('list', { name: 'Current participants' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'List' })).toBeChecked()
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
    expect(screen.queryByRole('button', { name: 'Add participants' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Invite link/)).not.toBeInTheDocument()
    // Anyone can open someone's details; nothing else for a participant.
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Priya' }))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['View details'])
    await userEvent.keyboard('{Escape}')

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
    await userEvent.click(screen.getByRole('button', { name: 'Add participants' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add participants' })

    await userEvent.click(within(dialog).getByRole('button', { name: 'Add participant' }))
    expect(await within(dialog).findByText('Enter their name.')).toBeInTheDocument()
    expect(addMembers).not.toHaveBeenCalled()

    await userEvent.type(within(dialog).getByLabelText(/Name/), 'Asha')
    await userEvent.type(within(dialog).getByLabelText(/Mobile number/), '+91 91234 56789')
    await userEvent.selectOptions(within(dialog).getByLabelText(/Role/), 'admin')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add participant' }))

    await waitFor(() =>
      expect(addMembers).toHaveBeenCalledWith(EVENT_ID, [
        { displayName: 'Asha', phone: '+91 91234 56789', email: '', role: 'admin', notes: '', invite: true },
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
    await userEvent.click(screen.getByRole('button', { name: 'Add participants' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add participants' })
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
    // The organizer: an admin can only look.
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Test User' }))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['View details'])
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Carol' }))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'View details',
      'Edit details',
      'Remove from event',
    ])
    await userEvent.keyboard('{Escape}')
    // ...and themselves.
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Bob' }))
    expect(screen.getByRole('menuitem', { name: 'Edit details' })).toBeInTheDocument()
  })

  it('adds several people at once, one per line, and catches duplicates first', async () => {
    vi.mocked(addMembers).mockResolvedValue([
      { id: 'm9', display_name: 'Asha' },
      { id: 'm10', display_name: 'Kiran' },
    ])
    openParticipants()
    await screen.findByRole('list', { name: 'Current participants' })
    await userEvent.click(screen.getByRole('button', { name: 'Add participants' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add participants' })
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Several people' }))
    const box = within(dialog).getByLabelText(/^People/)

    await userEvent.type(box, 'Priya{enter}Asha')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add people' }))
    expect(within(dialog).getByText(/Line 1: Someone with this name is already in the event./)).toBeInTheDocument()
    expect(addMembers).not.toHaveBeenCalled()

    await userEvent.clear(box)
    await userEvent.type(box, 'Asha{enter}{enter}Kiran, +91 91234 56789')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add people' }))
    await waitFor(() =>
      expect(addMembers).toHaveBeenCalledWith(EVENT_ID, [
        { displayName: 'Asha', phone: '', email: '', role: 'participant', notes: '' },
        { displayName: 'Kiran', phone: '+91 91234 56789', email: '', role: 'participant', notes: '' },
      ]),
    )
    expect(toast.success).toHaveBeenCalledWith('2 people were added.')
    expect(createInvitation).not.toHaveBeenCalled()
  })

  it('edits a participant’s details, keeping them the same person', async () => {
    vi.mocked(updateMember).mockResolvedValue({ id: 'm4' })
    openParticipants()
    await screen.findByRole('list', { name: 'Current participants' })
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Carol' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Edit details' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit Carol' })
    const save = within(dialog).getByRole('button', { name: 'Save changes' })
    expect(save).toBeDisabled()

    await userEvent.clear(within(dialog).getByLabelText(/^Name/))
    await userEvent.click(save)
    await userEvent.type(within(dialog).getByLabelText(/^Name/), 'Carol S')
    await userEvent.type(within(dialog).getByLabelText(/^Notes/), 'Vegetarian')
    await userEvent.click(save)
    await waitFor(() =>
      expect(updateMember).toHaveBeenCalledWith('m4', {
        displayName: 'Carol S',
        phone: '',
        email: '',
        notes: 'Vegetarian',
      }),
    )
    expect(toast.success).toHaveBeenCalledWith('Carol S’s details are saved.')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit Carol' })).not.toBeInTheDocument())
  })

  it('shows a participant’s details: contact, notes, collection payments, personal payments and balance', async () => {
    vi.mocked(listMembers).mockResolvedValue(ROSTER.map((m) => (m.id === 'm3' ? { ...m, notes: 'Joins on day 2' } : m)))
    vi.mocked(getCollection).mockResolvedValue({
      settings: { enabled: true, collectionType: 'fixed', defaultPaise: 200000, status: 'open' },
      fund: { balancePaise: 150000 },
      members: [{ memberId: 'm3', name: 'Priya', expectedPaise: 200000, receivedPaise: 150000 }],
    })
    vi.mocked(getMemberHistory).mockResolvedValue({
      payments: [
        { id: 'p1', payment_date: '2099-01-02', amountPaise: 100000, payment_method: 'upi', status: 'received' },
        { id: 'p2', payment_date: '2099-01-04', amountPaise: 50000, payment_method: 'cash', status: 'received' },
      ],
      returns: [],
    })
    vi.mocked(listExpenses).mockResolvedValue([
      {
        id: 'e1',
        title: 'Petrol',
        status: 'approved',
        expense_date: '2099-01-05',
        payments: [{ source: 'member', member_id: 'm3', amount: 3000 }],
        splits: [],
      },
    ])
    openParticipants()
    await screen.findByRole('list', { name: 'Current participants' })
    expect(within(rowFor('Priya')).getByText('Collection: Partial')).toBeInTheDocument()

    await userEvent.click(within(list()).getByRole('button', { name: 'Priya' }))
    const dialog = await screen.findByRole('dialog', { name: 'Priya' })
    expect(within(dialog).getByText('Joins on day 2')).toBeInTheDocument()
    expect(within(dialog).getByText('+91 98765 43210')).toBeInTheDocument()
    expect(within(dialog).getByText(/₹1,500.00 of ₹2,000.00/)).toBeInTheDocument()
    const payments = await within(dialog).findByRole('list', { name: 'Collection payments' })
    expect(within(payments).getAllByRole('listitem')).toHaveLength(2)
    expect(within(payments).getByText('UPI')).toBeInTheDocument()
    const personal = within(dialog).getByRole('list', { name: 'Personal expense payments' })
    expect(within(personal).getByText('Petrol')).toBeInTheDocument()
    expect(within(personal).getByText('₹3,000.00')).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Edit' }))
    expect(await screen.findByRole('dialog', { name: 'Edit Priya' })).toBeInTheDocument()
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
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(`/events/${EVENT_ID}/overview`))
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
