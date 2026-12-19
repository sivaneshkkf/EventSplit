import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import EventActivityPage from '@/pages/events/EventActivityPage'
import SettlementsPage from '@/pages/settlements/SettlementsPage'
import BalancesPage from '@/pages/splitting/BalancesPage'
import { RequireEventMember } from '@/routes/RequireEventMember'
import { listEventActivity } from '@/services/event.service'
import { getMyMembership, listMembers } from '@/services/member.service'
import {
  cancelSettlement,
  confirmSettlement,
  getBalances,
  getProofUrls,
  listAuditLog,
  listSettlements,
  recordSettlement,
  rejectSettlement,
} from '@/services/settlement.service'
import { renderRoutes } from '../test-utils'

vi.mock('@/services/member.service', () => ({ getMyMembership: vi.fn(), listMembers: vi.fn() }))
vi.mock('@/services/event.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listEventActivity: vi.fn(),
}))
vi.mock('@/services/settlement.service', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    validateProofFile: actual.validateProofFile,
    getBalances: vi.fn(),
    listSettlements: vi.fn(),
    recordSettlement: vi.fn(),
    confirmSettlement: vi.fn(),
    rejectSettlement: vi.fn(),
    cancelSettlement: vi.fn(),
    uploadSettlementProof: vi.fn(),
    getProofUrls: vi.fn(),
    listAuditLog: vi.fn(),
  }
})
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const EVENT_ID = '66666666-6666-4666-8666-666666666666'
const EVENT = { id: EVENT_ID, name: 'Ooty Trip', status: 'active', currency: 'INR' }
const PEOPLE = [
  ['m1', 'Siva', 'organizer', 'active', 700000, 300000, 400000],
  ['m2', 'Arun', 'admin', 'active', 500000, 300000, 200000],
  ['m3', 'Ajith', 'participant', 'active', 400000, 300000, 100000],
  ['m4', 'Anish', 'participant', 'active', 200000, 300000, -100000],
  ['m5', 'Bala', 'participant', 'invited', 0, 300000, -300000],
  ['m6', 'Kumar', 'participant', 'invited', 0, 300000, -300000],
]
const ROSTER = PEOPLE.map(([id, display_name, role, status]) => ({ id, display_name, role, status }))
const BALANCES = PEOPLE.map(([memberId, name, role, status, paidPaise, sharePaise, netPaise]) => ({
  memberId,
  name,
  role,
  status,
  hasAccount: status === 'active',
  paidPaise,
  sharePaise,
  sentPaise: 0,
  receivedPaise: 0,
  pendingOutPaise: 0,
  pendingInPaise: 0,
  netPaise,
}))
const settlement = (id, extra) => ({
  id,
  event_id: EVENT_ID,
  amount: 1000,
  status: 'pending',
  payment_method: 'upi',
  reference_number: 'UTR1',
  notes: null,
  review_note: null,
  proof_path: null,
  confirmed_by: null,
  confirmed_at: null,
  paid_at: '2027-01-12T06:30:00Z',
  created_at: '2027-01-12T06:30:00Z',
  ...extra,
})
const SETTLEMENTS = [
  settlement('s1', { from_member_id: 'm4', to_member_id: 'm2', created_by: 'm4' }),
  settlement('s2', { from_member_id: 'm6', to_member_id: 'm1', created_by: 'm2', amount: 500 }),
  settlement('s3', {
    from_member_id: 'm5',
    to_member_id: 'm1',
    created_by: 'm5',
    status: 'confirmed',
    confirmed_by: 'm1',
    confirmed_at: '2027-01-12T08:00:00Z',
  }),
]

const membership = (role, id) => ({ id, event_id: EVENT_ID, role, status: 'active', display_name: 'x', event: EVENT })
const routes = [
  {
    element: <Outlet />,
    children: [
      {
        path: 'events/:eventId',
        element: <RequireEventMember />,
        children: [
          { path: 'split', element: <BalancesPage /> },
          { path: 'settlements', element: <SettlementsPage /> },
          { path: 'activity', element: <EventActivityPage /> },
        ],
      },
    ],
  },
]
function open(path, role = 'organizer', id = 'm1') {
  vi.mocked(getMyMembership).mockResolvedValue(membership(role, id))
  return renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/${path}`] })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listMembers).mockResolvedValue(ROSTER)
  vi.mocked(getBalances).mockResolvedValue(BALANCES)
  vi.mocked(listSettlements).mockResolvedValue(SETTLEMENTS)
  vi.mocked(getProofUrls).mockResolvedValue({})
  vi.mocked(listEventActivity).mockResolvedValue([])
})

describe('BalancesPage', () => {
  it('shows each balance with a sign and the suggested payments (spec §8, §9.1)', async () => {
    open('split')
    const list = await screen.findByRole('list', { name: 'Balances' })
    const siva = within(list).getByText('Siva').closest('li')
    expect(within(siva).getByText('+₹4,000.00')).toBeInTheDocument()
    expect(within(siva).getByText('Gets back')).toBeInTheDocument()
    const bala = within(list).getByText('Bala').closest('li')
    expect(within(bala).getByText('−₹3,000.00')).toBeInTheDocument()
    expect(within(bala).getByText('Not joined yet')).toBeInTheDocument()

    const suggestions = screen.getByRole('list', { name: 'Suggested payments' })
    const items = within(suggestions).getAllByRole('listitem')
    expect(items).toHaveLength(4)
    // Mine first. Ties go to the smaller member id, so Anish (m4) pays Siva (m1), Kumar pays Ajith.
    expect(items[0]).toHaveTextContent('Bala pays you₹3,000.00')
    expect(within(suggestions).getByText('Anish pays you')).toBeInTheDocument()
  })

  it('records a suggested payment as received (confirmed by the receiver)', async () => {
    const user = userEvent.setup()
    vi.mocked(recordSettlement).mockResolvedValue({
      id: 'new',
      status: 'confirmed',
      amount: 3000,
      from_member_id: 'm5',
      to_member_id: 'm1',
    })
    open('split')
    const suggestions = await screen.findByRole('list', { name: 'Suggested payments' })
    await user.click(within(suggestions).getAllByRole('button', { name: 'Record received' })[0])

    const dialog = await screen.findByRole('dialog', { name: 'Record money you received' })
    expect(within(dialog).getByLabelText(/^Amount/)).toHaveValue('3000.00')
    expect(within(dialog).getByText(/counts as confirmed straight away/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Confirm received' }))

    await waitFor(() => expect(recordSettlement).toHaveBeenCalledTimes(1))
    const [eventId, values, { idempotencyKey }] = vi.mocked(recordSettlement).mock.calls[0]
    expect(eventId).toBe(EVENT_ID)
    expect(values).toMatchObject({ fromMemberId: 'm5', toMemberId: 'm1', amount: '3000.00', method: 'upi' })
    expect(idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('₹3,000.00 from Bala confirmed.'))
  })

  it('a debtor marks a payment as paid; overpaying is refused before sending', async () => {
    const user = userEvent.setup()
    vi.mocked(recordSettlement).mockResolvedValue({
      id: 'new',
      status: 'pending',
      amount: 500,
      from_member_id: 'm4',
      to_member_id: 'm1',
    })
    open('split', 'participant', 'm4')
    await user.click(await screen.findByRole('button', { name: 'Mark as paid' }))
    const dialog = await screen.findByRole('dialog', { name: 'Mark a payment as paid' })
    expect(within(dialog).getByLabelText(/^Paid by/)).toBeDisabled()

    const amount = within(dialog).getByLabelText(/^Amount/)
    await user.clear(amount)
    await user.type(amount, '1500')
    await user.click(within(dialog).getByRole('button', { name: 'Mark as paid' }))
    expect(await within(dialog).findByText(/At most ₹1,000.00/)).toBeInTheDocument()
    expect(recordSettlement).not.toHaveBeenCalled()

    await user.clear(amount)
    await user.type(amount, '500')
    await user.click(within(dialog).getByRole('button', { name: 'Mark as paid' }))
    await waitFor(() => expect(recordSettlement).toHaveBeenCalledTimes(1))
    expect(vi.mocked(recordSettlement).mock.calls[0][1]).toMatchObject({ fromMemberId: 'm4', toMemberId: 'm1' })
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('₹500.00 marked as paid. Waiting for Siva to confirm.'),
    )
  })

  it('a participant cannot record suggestions between other people', async () => {
    open('split', 'participant', 'm3')
    const suggestions = await screen.findByRole('list', { name: 'Suggested payments' })
    expect(within(suggestions).getAllByRole('button')).toHaveLength(1) // only "Kumar pays you"
  })

  it('says when everyone is settled', async () => {
    vi.mocked(getBalances).mockResolvedValue(BALANCES.map((b) => ({ ...b, netPaise: 0 })))
    open('split')
    expect(await screen.findByText('Everyone is settled up.')).toBeInTheDocument()
  })

  it('shows an error with retry', async () => {
    vi.mocked(getBalances).mockRejectedValue(new Error('offline'))
    open('split')
    expect(await screen.findByText("Couldn't load balances")).toBeInTheDocument()
  })
})

describe('SettlementsPage', () => {
  it('lists payments with status, and what waits for me', async () => {
    open('settlements')
    const waiting = await screen.findByRole('list', { name: 'Payments waiting for your confirmation' })
    // Kumar has no account, so the organizer confirms for him; Arun's own payment is his to confirm.
    expect(within(waiting).getAllByRole('listitem')).toHaveLength(1)
    expect(within(waiting).getByText('Kumar')).toBeInTheDocument()

    const all = screen.getByRole('list', { name: 'Payments' })
    expect(within(all).getAllByRole('listitem')).toHaveLength(3)
    expect(within(all).getByText('Waiting for Arun to confirm')).toBeInTheDocument()
    expect(within(all).getAllByText('Confirmed').length).toBeGreaterThan(0)
  })

  it('the receiver confirms after a second look', async () => {
    const user = userEvent.setup()
    vi.mocked(confirmSettlement).mockResolvedValue({ ...SETTLEMENTS[0], status: 'confirmed' })
    open('settlements', 'admin', 'm2')
    const waiting = await screen.findByRole('list', { name: 'Payments waiting for your confirmation' })
    await user.click(within(waiting).getAllByRole('button', { name: 'Confirm received' })[0])
    const dialog = await screen.findByRole('dialog', { name: 'Confirm you received it?' })
    expect(dialog).toHaveTextContent('₹1,000.00 from Anish to Arun')
    await user.click(within(dialog).getByRole('button', { name: 'Confirm received' }))
    await waitFor(() => expect(confirmSettlement).toHaveBeenCalledWith('s1'))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Confirmed ₹1,000.00 from Anish to Arun.'))
  })

  it('rejecting needs a reason', async () => {
    const user = userEvent.setup()
    vi.mocked(rejectSettlement).mockResolvedValue({})
    open('settlements', 'admin', 'm2')
    const waiting = await screen.findByRole('list', { name: 'Payments waiting for your confirmation' })
    await user.click(within(waiting).getAllByRole('button', { name: 'Not received' })[0])
    const dialog = await screen.findByRole('dialog', { name: 'Reject this payment?' })
    await user.click(within(dialog).getByRole('button', { name: 'Reject payment' }))
    expect(await within(dialog).findByText(/Say why/)).toBeInTheDocument()
    expect(rejectSettlement).not.toHaveBeenCalled()
    await user.type(within(dialog).getByLabelText(/Reason/), 'Not received yet')
    await user.click(within(dialog).getByRole('button', { name: 'Reject payment' }))
    await waitFor(() => expect(rejectSettlement).toHaveBeenCalledWith('s1', 'Not received yet'))
  })

  it('the payer can cancel their pending payment but not confirm it', async () => {
    const user = userEvent.setup()
    vi.mocked(cancelSettlement).mockResolvedValue({})
    open('settlements', 'participant', 'm4')
    const all = await screen.findByRole('list', { name: 'Payments' })
    expect(screen.queryByRole('list', { name: 'Payments waiting for your confirmation' })).not.toBeInTheDocument()
    expect(within(all).queryByRole('button', { name: 'Confirm received' })).not.toBeInTheDocument()
    await user.click(within(all).getByRole('button', { name: 'More actions for this payment' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel payment' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cancel this payment?' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel payment' }))
    await waitFor(() => expect(cancelSettlement).toHaveBeenCalledWith('s1', null))
  })

  it('filters by status', async () => {
    const user = userEvent.setup()
    open('settlements', 'participant', 'm3')
    const all = await screen.findByRole('list', { name: 'Payments' })
    await user.selectOptions(screen.getByLabelText('Show'), 'confirmed')
    expect(within(all).getAllByRole('listitem')).toHaveLength(1)
  })

  it('has an empty state', async () => {
    vi.mocked(listSettlements).mockResolvedValue([])
    open('settlements')
    expect(await screen.findByText('No payments yet')).toBeInTheDocument()
  })
})

describe('Audit log', () => {
  it('is offered to managers with before and after values', async () => {
    const user = userEvent.setup()
    vi.mocked(listAuditLog).mockResolvedValue([
      {
        id: 'a1',
        actor_id: 'm2',
        action: 'settlement.confirmed',
        entity_type: 'settlement',
        entity_id: 's1',
        old_values: { status: 'pending' },
        new_values: { status: 'confirmed' },
        created_at: '2027-01-12T08:00:00Z',
      },
    ])
    open('activity')
    await user.click(await screen.findByRole('radio', { name: 'Audit log' }))
    const log = await screen.findByRole('list', { name: 'Audit log' })
    expect(within(log).getByText('Arun')).toBeInTheDocument()
    expect(within(log).getByText(/Confirmed a payment/)).toBeInTheDocument()
    expect(within(log).getByText('pending')).toBeInTheDocument()
    expect(within(log).getByText('confirmed')).toBeInTheDocument()
  })

  it('is not offered to participants', async () => {
    open('activity', 'participant', 'm3')
    expect(await screen.findByText('Activity history')).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Audit log' })).not.toBeInTheDocument()
    expect(listAuditLog).not.toHaveBeenCalled()
  })
})
