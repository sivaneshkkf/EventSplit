import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { exportReport } from '@/features/reports/exportReport'
import HomePage from '@/pages/home/HomePage'
import ReportsPage from '@/pages/reports/ReportsPage'
import { RequireEventMember } from '@/routes/RequireEventMember'
import { getCollection, getFundLedger } from '@/services/collection.service'
import { listExpenses } from '@/services/expense.service'
import { getCoverUrls, listMyEvents } from '@/services/event.service'
import { getMyMembership, listMembers } from '@/services/member.service'
import { getMyProfile } from '@/services/profile.service'
import { getMyDashboard, getMyEventStats } from '@/services/report.service'
import { getBalances, listSettlements } from '@/services/settlement.service'
import { renderRoutes } from '../test-utils'

vi.mock('@/services/member.service', () => ({ getMyMembership: vi.fn(), listMembers: vi.fn() }))
vi.mock('@/services/expense.service', () => ({
  listExpenses: vi.fn(),
  createExpense: vi.fn(),
  updateExpense: vi.fn(),
  uploadReceipts: vi.fn(),
}))
vi.mock('@/services/settlement.service', () => ({ getBalances: vi.fn(), listSettlements: vi.fn() }))
vi.mock('@/services/report.service', () => ({ getMyDashboard: vi.fn(), getMyEventStats: vi.fn() }))
vi.mock('@/services/collection.service', () => ({ getCollection: vi.fn(), getFundLedger: vi.fn() }))
vi.mock('@/services/profile.service', () => ({ getMyProfile: vi.fn() }))
vi.mock('@/services/event.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listMyEvents: vi.fn(),
  getCoverUrls: vi.fn(),
}))
vi.mock('@/features/reports/exportReport', () => ({ exportReport: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const EVENT_ID = '66666666-6666-4666-8666-666666666666'
const EVENT = { id: EVENT_ID, name: 'Ooty Trip', status: 'active', currency: 'INR', start_date: '2027-01-10' }
const ROSTER = [
  { id: 'm1', display_name: 'Siva', role: 'organizer', status: 'active' },
  { id: 'm2', display_name: 'Arun', role: 'admin', status: 'active' },
]
const EXPENSES = [
  {
    id: 'e1',
    title: 'Hotel',
    amount: 6000,
    status: 'approved',
    expense_date: '2027-01-10',
    created_at: '2027-01-10T10:00:00Z',
    category_id: 'c-hotel',
    category: { id: 'c-hotel', name: 'Accommodation', icon: 'bed-double' },
    payments: [{ member_id: 'm1', amount: 6000 }],
    splits: [
      { member_id: 'm1', share_amount: 3000 },
      { member_id: 'm2', share_amount: 3000 },
    ],
  },
  {
    id: 'e2',
    title: 'Chai',
    amount: 60,
    status: 'pending',
    expense_date: '2027-01-11',
    created_at: '2027-01-11T10:00:00Z',
    category_id: 'c-food',
    category: { id: 'c-food', name: 'Food and Drinks', icon: 'utensils' },
    payments: [{ member_id: 'm2', amount: 60 }],
    splits: [{ member_id: 'm2', share_amount: 60 }],
  },
]
const BALANCES = [
  {
    memberId: 'm1',
    name: 'Siva',
    paidPaise: 600000,
    sharePaise: 300000,
    sentPaise: 0,
    receivedPaise: 0,
    netPaise: 300000,
  },
  { memberId: 'm2', name: 'Arun', paidPaise: 0, sharePaise: 300000, sentPaise: 0, receivedPaise: 0, netPaise: -300000 },
]
const SETTLEMENTS = [
  {
    id: 's1',
    from_member_id: 'm2',
    to_member_id: 'm1',
    amount: 1000,
    status: 'pending',
    payment_method: 'upi',
    paid_at: '2027-01-12T10:00:00Z',
    created_at: '2027-01-12T10:00:00Z',
  },
]

const routes = [
  {
    element: <Outlet />,
    children: [
      { index: true, element: <HomePage /> },
      {
        path: 'events/:eventId',
        element: <RequireEventMember />,
        children: [{ path: 'reports', element: <ReportsPage /> }],
      },
    ],
  },
]
const open = (path) => renderRoutes(routes, { initialEntries: [path] })

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getMyMembership).mockResolvedValue({
    id: 'm2',
    event_id: EVENT_ID,
    role: 'admin',
    status: 'active',
    event: EVENT,
  })
  vi.mocked(listMembers).mockResolvedValue(ROSTER)
  vi.mocked(listExpenses).mockResolvedValue(EXPENSES)
  vi.mocked(getBalances).mockResolvedValue(BALANCES)
  vi.mocked(listSettlements).mockResolvedValue(SETTLEMENTS)
  vi.mocked(getMyProfile).mockResolvedValue({ full_name: 'Siva Kumar' })
  vi.mocked(getCoverUrls).mockResolvedValue({})
  vi.mocked(getCollection).mockResolvedValue({ settings: null, fund: null, members: [] })
  vi.mocked(getFundLedger).mockResolvedValue([])
})

describe('ReportsPage', () => {
  it('shows the summary, categories, member-wise report, history and settlements', async () => {
    open(`/events/${EVENT_ID}/reports`)
    const summary = await screen.findByRole('region', { name: 'Summary' })
    expect(within(summary).getByText('Total expenses').closest('div').parentElement).toHaveTextContent('₹6,000.00')
    expect(within(summary).getByText('1 waiting for approval')).toBeInTheDocument()

    const categories = screen.getByRole('list', { name: 'Spending by category' })
    expect(within(categories).getAllByRole('listitem')).toHaveLength(1) // the pending chai doesn't count
    expect(categories).toHaveTextContent('Accommodation₹6,000.00100%')

    const members = screen.getAllByRole('table', { name: 'Member-wise report' })[0]
    expect(within(members).getByText('+₹3,000.00')).toBeInTheDocument()
    expect(within(members).getByText('−₹3,000.00')).toBeInTheDocument()

    const history = screen.getAllByRole('table', { name: 'Expense history' })[0]
    const rows = within(history).getAllByRole('row')
    expect(rows[1]).toHaveTextContent('Hotel')
    expect(rows[2]).toHaveTextContent('ChaiFood and DrinksArun₹60.00Pending')

    const settlements = screen.getAllByRole('table', { name: 'Settlement history' })[0]
    expect(within(settlements).getByText('UPI')).toBeInTheDocument()
  })

  it('exports PDF and Excel, and prints', async () => {
    const user = userEvent.setup()
    vi.mocked(exportReport).mockResolvedValue(undefined)
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    open(`/events/${EVENT_ID}/reports`)
    await user.click(await screen.findByRole('button', { name: 'PDF' }))
    await waitFor(() => expect(exportReport).toHaveBeenCalledTimes(1))
    const [kind, report, ctx] = vi.mocked(exportReport).mock.calls[0]
    expect(kind).toBe('pdf')
    expect(report.summary.totalPaise).toBe(600000)
    expect(ctx.event.name).toBe('Ooty Trip')
    expect(ctx.nameOf('m2')).toBe('Arun')
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('PDF downloaded.'))

    await user.click(screen.getByRole('button', { name: 'Excel' }))
    await waitFor(() => expect(vi.mocked(exportReport).mock.calls[1][0]).toBe('excel'))
    await user.click(screen.getByRole('button', { name: 'Print' }))
    expect(print).toHaveBeenCalled()
  })

  it('says when an export fails', async () => {
    const user = userEvent.setup()
    vi.mocked(exportReport).mockRejectedValue(new Error('Out of memory'))
    open(`/events/${EVENT_ID}/reports`)
    await user.click(await screen.findByRole('button', { name: 'Excel' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Out of memory'))
  })

  it('adds the initial collection, fund report and statements when the event has a fund (spec §15)', async () => {
    const user = userEvent.setup()
    vi.mocked(exportReport).mockResolvedValue(undefined)
    const person = (memberId, name, receivedPaise) => ({
      memberId,
      name,
      expectedPaise: 200000,
      receivedPaise,
      paymentCount: receivedPaise ? 1 : 0,
      lastPaymentDate: null,
    })
    vi.mocked(getCollection).mockResolvedValue({
      settings: { enabled: true, collectionType: 'fixed', defaultPaise: 200000, deadline: null, status: 'active' },
      fund: {
        balancePaise: 150000,
        collectedPaise: 300000,
        reversedPaise: 0,
        spentPaise: 150000,
        refundedPaise: 0,
        carriedForwardPaise: 0,
        adjustedInPaise: 0,
        adjustedOutPaise: 0,
      },
      members: [person('m1', 'Siva', 200000), person('m2', 'Arun', 100000)],
    })
    open(`/events/${EVENT_ID}/reports`)
    const section = await screen.findByRole('region', { name: 'Initial collection and event fund' })
    expect(within(section).getByText('Expected collection').closest('div').parentElement).toHaveTextContent('₹4,000.00')
    expect(within(section).getByText('Spent on expenses').closest('div')).toHaveTextContent('−₹1,500.00')
    expect(within(section).getByText('Closing balance').closest('div')).toHaveTextContent('₹1,500.00')
    expect(within(section).getAllByRole('table', { name: 'Participant statements' })[0]).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'PDF' }))
    await waitFor(() => expect(exportReport).toHaveBeenCalledTimes(1))
    const ctx = vi.mocked(exportReport).mock.calls[0][2]
    expect(ctx.collection.fund.balancePaise).toBe(150000)
    expect(ctx.ledger).toEqual([])
  })

  it('has empty and error states', async () => {
    vi.mocked(listExpenses).mockResolvedValueOnce([])
    const { unmount } = open(`/events/${EVENT_ID}/reports`)
    expect(await screen.findByText('Nothing to report yet')).toBeInTheDocument()
    unmount()
    vi.mocked(getBalances).mockRejectedValueOnce(new Error('offline'))
    open(`/events/${EVENT_ID}/reports`)
    expect(await screen.findByText("Couldn't load the report")).toBeInTheDocument()
  })
})

const DASHBOARD = {
  totals: [
    { currency: 'INR', totalSpentPaise: 1800000, mySharePaise: 300000, toPayPaise: 0, toReceivePaise: 400000 },
    { currency: 'USD', totalSpentPaise: 30000, mySharePaise: 15000, toPayPaise: 2500, toReceivePaise: 0 },
  ],
  categories: [
    { currency: 'INR', categoryId: 'c-food', name: 'Food and Drinks', icon: 'utensils', amountPaise: 300000 },
    { currency: 'USD', categoryId: 'c-hotel', name: 'Accommodation', icon: 'bed-double', amountPaise: 15000 },
  ],
  monthly: [{ currency: 'INR', month: '2026-12', amountPaise: 300000 }],
  recentExpenses: [
    {
      id: 'e1',
      event_id: EVENT_ID,
      event_name: 'Ooty Trip',
      title: 'Trip',
      currency: 'INR',
      amountPaise: 1800000,
      status: 'approved',
      expense_date: '2026-12-10',
      category_icon: 'utensils',
    },
  ],
  pendingSettlements: [
    {
      id: 's1',
      event_id: EVENT_ID,
      event_name: 'Ooty Trip',
      currency: 'INR',
      amountPaise: 50000,
      direction: 'receive',
      from_name: 'Anish',
      to_name: 'Siva',
    },
  ],
  recentActivity: [
    {
      id: 'a1',
      event_id: EVENT_ID,
      event_name: 'Ooty Trip',
      description: 'Anish marked INR 500.00 as paid',
      created_at: '2026-12-17T08:00:00Z',
    },
  ],
}

describe('Landing page: what needs your attention', () => {
  beforeEach(() => {
    vi.mocked(listMyEvents).mockResolvedValue([{ ...EVENT, my_role: 'organizer', member_count: 6, end_date: null }])
    vi.mocked(getMyEventStats).mockResolvedValue({ uniquePeople: 6, events: [] })
    vi.mocked(getMyDashboard).mockResolvedValue(DASHBOARD)
  })

  it('shows what you owe and are owed per currency, and payments to confirm', async () => {
    open('/')
    const panel = await screen.findByRole('region', { name: 'Needs your attention' })
    expect(panel).toHaveTextContent('You will receive ₹4,000.00')
    expect(panel).toHaveTextContent('You need to pay $25.00')
    const waiting = within(panel).getByRole('list', { name: 'Payments waiting' })
    expect(within(waiting).getByRole('link')).toHaveAttribute('href', `/events/${EVENT_ID}/settlements`)
    expect(waiting).toHaveTextContent('Anish paid you: confirm it')
  })

  it('stays out of the way when nothing is owed or waiting', async () => {
    vi.mocked(getMyDashboard).mockResolvedValue({
      ...DASHBOARD,
      totals: DASHBOARD.totals.map((t) => ({ ...t, toPayPaise: 0, toReceivePaise: 0 })),
      pendingSettlements: [],
    })
    open('/')
    await screen.findByRole('list', { name: 'Events' })
    await waitFor(() => expect(getMyDashboard).toHaveBeenCalled())
    expect(screen.queryByRole('region', { name: 'Needs your attention' })).not.toBeInTheDocument()
  })

  it('shows an error when it cannot load', async () => {
    vi.mocked(getMyDashboard).mockRejectedValue(new Error('offline'))
    open('/')
    expect(await screen.findByText("Couldn't load what you owe and are owed")).toBeInTheDocument()
  })
})
