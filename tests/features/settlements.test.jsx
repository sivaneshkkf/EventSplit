import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import EventActivityPage from '@/pages/events/EventActivityPage'
import SplitPage from '@/pages/splitting/SplitPage'
import { RequireEventMember } from '@/routes/RequireEventMember'
import { getCollection } from '@/services/collection.service'
import { listEventActivity, updateEventStatus } from '@/services/event.service'
import { listExpenses } from '@/services/expense.service'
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
  updateEventStatus: vi.fn(),
}))
vi.mock('@/services/expense.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listExpenses: vi.fn(),
}))
vi.mock('@/services/collection.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getCollection: vi.fn(),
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
          { path: 'split', element: <SplitPage /> },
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
  // One approved ₹18,000 expense: the six ₹3,000 shares add up to it.
  vi.mocked(listExpenses).mockResolvedValue([{ id: 'e1', amount: 18000, status: 'approved', payments: [], splits: [] }])
  vi.mocked(getCollection).mockResolvedValue({ settings: null, fund: null, members: [] })
})

describe('Split page: summary', () => {
  it('shows each balance with a sign and the suggested payments (spec §8, §9.1)', async () => {
    open('split')
    const table = await screen.findByRole('table', { name: 'Participant results' })
    const siva = within(table).getByText('Siva').closest('tr')
    expect(within(siva).getByText('+₹4,000.00')).toBeInTheDocument()
    expect(within(siva).getByText('Gets back')).toBeInTheDocument()
    const bala = within(table).getByText('Bala').closest('tr')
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
    expect(await screen.findByText("Couldn't load the split")).toBeInTheDocument()
  })

  it('shows the totals and each participant’s paid, share and net (spec §11)', async () => {
    open('split')
    const totals = await screen.findByRole('region', { name: 'Split totals' })
    const card = (label) => within(totals).getByText(label).closest('[data-stat-card]')
    expect(card('Total expenses')).toHaveTextContent('₹18,000.00')
    expect(card('Shares allocated')).toHaveTextContent('₹18,000.00')
    expect(card('Shares allocated')).toHaveTextContent('Matches the expenses')
    expect(card('Remaining fund')).toHaveTextContent('No event fund')

    const table = screen.getByRole('table', { name: 'Participant results' })
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent)
    const anish = within(table).getByText('Anish').closest('tr')
    expect(anish.cells[headers.indexOf('Paid personally')]).toHaveTextContent('₹2,000.00')
    expect(anish.cells[headers.indexOf('Share')]).toHaveTextContent('₹3,000.00')
    expect(anish.cells[headers.indexOf('Net')]).toHaveTextContent('Owes')
    // On a phone the share sits under the name, where the column is hidden.
    expect(anish.cells[headers.indexOf('Participant')]).toHaveTextContent('Share ₹3,000.00')
    // Without a fund there is nothing contributed to show.
    expect(headers).not.toContain('Contributed')
  })

  it('lets the organizer review before finalizing, and blocks it while anything is open', async () => {
    const user = userEvent.setup()
    open('split')
    await user.click(await screen.findByRole('button', { name: 'Review and finalize' }))
    const dialog = await screen.findByRole('dialog', { name: 'Review and finalize' })
    const checks = within(dialog).getByRole('list', { name: 'Final checks' })
    expect(checks).toHaveTextContent('Done: Every expense is approved or rejected')
    expect(checks).toHaveTextContent('Done: Shares add up to the expenses')
    expect(checks).toHaveTextContent('Done: No payments waiting for confirmation')
    expect(checks).toHaveTextContent('Still open: Everyone is settled6 people have money to pay or get back')
    expect(within(dialog).getByRole('button', { name: 'Mark event completed' })).toBeDisabled()
    expect(updateEventStatus).not.toHaveBeenCalled()
  })

  it('marks the event completed once everything is settled, after a confirmation', async () => {
    const user = userEvent.setup()
    vi.mocked(getBalances).mockResolvedValue(BALANCES.map((b) => ({ ...b, netPaise: 0 })))
    vi.mocked(updateEventStatus).mockResolvedValue({ ...EVENT, status: 'completed' })
    open('split')
    await user.click(await screen.findByRole('button', { name: 'Review and finalize' }))
    const dialog = await screen.findByRole('dialog', { name: 'Review and finalize' })
    await user.click(within(dialog).getByRole('button', { name: 'Mark event completed' }))
    const confirm = await screen.findByRole('dialog', { name: 'Mark Ooty Trip completed?' })
    await user.click(within(confirm).getByRole('button', { name: 'Mark completed' }))
    await waitFor(() => expect(updateEventStatus).toHaveBeenCalledWith(EVENT_ID, 'completed'))
    expect(toast.success).toHaveBeenCalledWith('Ooty Trip is completed.')
  })

  it('does not offer finalizing to admins and participants', async () => {
    open('split', 'admin', 'm2')
    await screen.findByRole('table', { name: 'Participant results' })
    expect(screen.queryByRole('button', { name: 'Review and finalize' })).not.toBeInTheDocument()
  })
})

describe('Split page: Payments view', () => {
  it('lists payments with status, and what waits for me', async () => {
    open('split?view=payments')
    const waiting = await screen.findByRole('list', { name: 'Payments waiting for your confirmation' })
    // Kumar has no account, so the organizer confirms for him; Arun's own payment is his to confirm.
    expect(within(waiting).getAllByRole('listitem')).toHaveLength(1)
    expect(within(waiting).getByText('Kumar')).toBeInTheDocument()

    const all = screen.getByRole('table', { name: 'Payments' })
    expect(within(all).getAllByRole('row').slice(1)).toHaveLength(3)
    expect(within(all).getByText('Waiting for Arun to confirm')).toBeInTheDocument()
    expect(within(all).getAllByText('Confirmed').length).toBeGreaterThan(0)
  })

  it('the receiver confirms after a second look', async () => {
    const user = userEvent.setup()
    vi.mocked(confirmSettlement).mockResolvedValue({ ...SETTLEMENTS[0], status: 'confirmed' })
    open('split?view=payments', 'admin', 'm2')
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
    open('split?view=payments', 'admin', 'm2')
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
    open('split?view=payments', 'participant', 'm4')
    const all = await screen.findByRole('table', { name: 'Payments' })
    expect(screen.queryByRole('list', { name: 'Payments waiting for your confirmation' })).not.toBeInTheDocument()
    await user.click(within(all).getByRole('button', { name: 'Actions for ₹1,000.00 from Anish to Arun' }))
    expect(screen.queryByRole('menuitem', { name: 'Confirm received' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel payment' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cancel this payment?' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel payment' }))
    await waitFor(() => expect(cancelSettlement).toHaveBeenCalledWith('s1', null))
  })

  it('filters by status', async () => {
    const user = userEvent.setup()
    open('split?view=payments', 'participant', 'm3')
    const all = await screen.findByRole('table', { name: 'Payments' })
    expect(screen.queryByRole('combobox', { name: 'Show' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Show' }), 'confirmed')
    expect(within(all).getAllByRole('row').slice(1)).toHaveLength(1)
  })

  it('has an empty state', async () => {
    vi.mocked(listSettlements).mockResolvedValue([])
    open('split?view=payments')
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
