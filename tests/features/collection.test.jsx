import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CollectionPage from '@/pages/collection/CollectionPage'
import SplitPage from '@/pages/splitting/SplitPage'
import { RequireEventMember } from '@/routes/RequireEventMember'
import {
  getCollection,
  getFundLedger,
  getMemberHistory,
  listCollectionPayments,
  recordBulkCollection,
  recordCollectionPayment,
  recordRefund,
} from '@/services/collection.service'
import { getMyMembership, listMembers } from '@/services/member.service'
import { listExpenses } from '@/services/expense.service'
import { getBalances, listSettlements } from '@/services/settlement.service'
import { renderRoutes } from '../test-utils'

vi.mock('@/services/member.service', () => ({ getMyMembership: vi.fn(), listMembers: vi.fn() }))
vi.mock('@/services/settlement.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getBalances: vi.fn(),
  listSettlements: vi.fn(),
}))
vi.mock('@/services/expense.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listExpenses: vi.fn(),
}))
vi.mock('@/services/collection.service', () => ({
  getCollection: vi.fn(),
  getFundLedger: vi.fn(),
  getMemberHistory: vi.fn(),
  listCollectionPayments: vi.fn(),
  recordCollectionPayment: vi.fn(),
  recordBulkCollection: vi.fn(),
  recordRefund: vi.fn(),
  reverseCollectionPayment: vi.fn(),
  recordAdjustment: vi.fn(),
  setCollectionStatus: vi.fn(),
  setupCollection: vi.fn(),
  updateContribution: vi.fn(),
  uploadCollectionReceipt: vi.fn(),
  getCollectionReceiptUrl: vi.fn(),
}))
// Offline drafts live in IndexedDB; an in-memory table stands in for it.
vi.mock('@/db/indexedDB', () => {
  const rows = new Map()
  return {
    db: {
      collectionDrafts: {
        rows,
        put: async (row) => void rows.set(row.id, { ...row }),
        get: async (id) => rows.get(id),
        delete: async (id) => void rows.delete(id),
        where: () => ({
          equals: (eventId) => ({ toArray: async () => [...rows.values()].filter((r) => r.eventId === eventId) }),
        }),
      },
    },
  }
})
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }))

const EVENT_ID = '77777777-7777-4777-8777-777777777777'
const EVENT = { id: EVENT_ID, name: 'Goa Trip', status: 'active', currency: 'INR' }
const PEOPLE = [
  ['m1', 'Siva', 'organizer', 200000, 200000],
  ['m2', 'Arun', 'admin', 200000, 200000],
  ['m3', 'Ajith', 'participant', 200000, 100000],
  ['m4', 'Anish', 'participant', 200000, 0],
  ['m5', 'Bala', 'participant', 200000, 150000],
  ['m6', 'Kumar', 'participant', 200000, 0],
]
const MEMBERS = PEOPLE.map(([memberId, name, role, expectedPaise, receivedPaise]) => ({
  memberId,
  name,
  role,
  status: 'active',
  hasAccount: true,
  expectedPaise,
  isCustom: false,
  receivedPaise,
  refundedPaise: 0,
  adjustedInPaise: 0,
  adjustedOutPaise: 0,
  paymentCount: receivedPaise ? 1 : 0,
  lastPaymentDate: receivedPaise ? '2026-12-01' : null,
}))
const FUND = {
  balancePaise: 650000,
  collectedPaise: 650000,
  reversedPaise: 0,
  spentPaise: 0,
  refundedPaise: 0,
  carriedForwardPaise: 0,
  adjustedInPaise: 0,
  adjustedOutPaise: 0,
  transactionCount: 4,
  pendingSpendingPaise: 0,
}
const COLLECTION = {
  settings: { enabled: true, collectionType: 'fixed', defaultPaise: 200000, deadline: null, status: 'active' },
  fund: FUND,
  members: MEMBERS,
}
const LEDGER = [
  {
    id: 't1',
    transaction_type: 'collection',
    direction: 'in',
    amountPaise: 200000,
    balancePaise: 200000,
    description: 'Collection from Siva',
    transaction_date: '2026-12-01',
  },
]

const payment = (id, member_id, member_name, amountPaise, payment_method, payment_date, extra = {}) => ({
  id,
  member_id,
  member_name,
  amount: amountPaise / 100,
  amountPaise,
  payment_method,
  payment_date,
  reference_number: null,
  notes: null,
  status: 'received',
  receipt_path: null,
  recorded_by_name: 'Siva',
  reversed_by_name: null,
  reversal_reason: null,
  ...extra,
})
/** list_collection_payments: one record per payment, newest first, a reversal kept. */
const PAYMENTS = [
  payment('p1', 'm5', 'Bala', 150000, 'upi', '2026-12-03', { reference_number: 'UPI-77', notes: 'first part' }),
  payment('p2', 'm3', 'Ajith', 100000, 'cash', '2026-12-02', { recorded_by_name: 'Arun' }),
  payment('p3', 'm3', 'Ajith', 100000, 'bank_transfer', '2026-12-01', {
    status: 'reversed',
    reversed_by_name: 'Siva',
    reversal_reason: 'Entered twice',
  }),
  payment('p4', 'm1', 'Siva', 200000, 'cash', '2026-11-30'),
  payment('p5', 'm2', 'Arun', 200000, 'upi', '2026-11-30'),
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
          { path: 'collections', element: <CollectionPage /> },
          { path: 'split', element: <SplitPage /> },
        ],
      },
    ],
  },
]
function open(path = 'collections', role = 'organizer', id = 'm1') {
  vi.mocked(getMyMembership).mockResolvedValue(membership(role, id))
  return renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/${path}`] })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listMembers).mockResolvedValue([])
  vi.mocked(getCollection).mockResolvedValue(COLLECTION)
  vi.mocked(getFundLedger).mockResolvedValue(LEDGER)
  vi.mocked(getMemberHistory).mockResolvedValue({ payments: [], returns: [] })
  vi.mocked(listSettlements).mockResolvedValue([])
  vi.mocked(listCollectionPayments).mockResolvedValue(PAYMENTS)
  vi.mocked(listExpenses).mockResolvedValue([])
})
afterEach(() => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})

describe('CollectionPage', () => {
  it('shows only expected, received and pending at the top, then each participant (scenario 1)', async () => {
    open()
    const summary = await screen.findByRole('region', { name: 'Collection summary' })
    const card = (label) => within(summary).getByText(label).closest('[data-stat-card]')
    expect(card('Expected')).toHaveTextContent('₹12,000.00')
    expect(card('Expected')).toHaveTextContent('6 participants')
    expect(card('Received')).toHaveTextContent('₹6,500.00')
    expect(card('Received')).toHaveTextContent('54.16% collected')
    expect(card('Pending')).toHaveTextContent('₹5,500.00')
    expect(summary.querySelectorAll('[data-stat-card]')).toHaveLength(3)
    const table = screen.getByRole('table', { name: 'Participant collection' })
    const ajith = within(table).getByText('Ajith').closest('tr')
    // Once under the name (phones) and once in the Status column (wider screens).
    expect(within(ajith).getAllByText('Partial')).toHaveLength(2)
    expect(within(ajith).getAllByText('₹1,000.00')).toHaveLength(2)
    // The fund's details moved to the Event Fund page; the collection links to it.
    expect(screen.getByRole('link', { name: 'Open event fund' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/split?view=fund`,
    )
    expect(getFundLedger).not.toHaveBeenCalled()
  })

  it('lists whoever has paid the most first, until another order is chosen', async () => {
    const user = userEvent.setup()
    open()
    const table = await screen.findByRole('table', { name: 'Participant collection' })
    const names = () =>
      within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row.cells[0]).getByRole('button').textContent)
    expect(names()).toEqual(['Arun', 'Siva (you)', 'Bala', 'Ajith', 'Anish', 'Kumar'])
    // It is the normal order, so it doesn't count as a filter that is on.
    const section = screen.getByRole('region', { name: 'Participants' })
    await user.click(within(section).getByRole('button', { name: 'Filters' }))
    const sort = within(section).getByRole('combobox', { name: 'Sort by' })
    expect(sort).toHaveValue('received')
    await user.selectOptions(sort, 'name')
    expect(names()).toEqual(['Ajith', 'Anish', 'Arun', 'Bala', 'Kumar', 'Siva (you)'])
    expect(within(section).getByRole('button', { name: 'Filters (1 on)' })).toBeInTheDocument()
  })

  it('filters to the unpaid participants', async () => {
    const user = userEvent.setup()
    open()
    const table = await screen.findByRole('table', { name: 'Participant collection' })
    // The filters stay folded away until the Filters button is pressed.
    const section = screen.getByRole('region', { name: 'Participants' })
    const filters = within(section).getByRole('button', { name: 'Filters' })
    expect(filters).toHaveAttribute('aria-expanded', 'false')
    expect(within(section).queryByRole('combobox', { name: 'Status' })).not.toBeInTheDocument()
    await user.click(filters)
    expect(filters).toHaveAttribute('aria-expanded', 'true')
    await user.selectOptions(within(section).getByRole('combobox', { name: 'Status' }), 'unpaid')
    const names = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row.cells[0]).getByRole('button').textContent)
    expect(names).toEqual(['Anish', 'Kumar'])
    // The button counts the filters that are on.
    expect(within(section).getByRole('button', { name: 'Filters (1 on)' })).toBeInTheDocument()
  })

  it('records a part payment with a single idempotency key (scenario 2)', async () => {
    const user = userEvent.setup()
    vi.mocked(recordCollectionPayment).mockResolvedValue({ id: 'p9', receipt_path: null })
    open()
    const table = await screen.findByRole('table', { name: 'Participant collection' })
    const anish = within(table).getByText('Anish').closest('tr')
    await user.click(within(anish).getByRole('button', { name: 'Record' }))
    const dialog = await screen.findByRole('dialog', { name: 'Record a contribution' })
    const amount = within(dialog).getByLabelText(/^Amount received now/)
    expect(amount).toHaveValue('2000.00')
    await user.clear(amount)
    await user.type(amount, '1200')
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }))
    await waitFor(() => expect(recordCollectionPayment).toHaveBeenCalledTimes(1))
    const [eventId, values, { idempotencyKey }] = vi.mocked(recordCollectionPayment).mock.calls[0]
    expect(eventId).toBe(EVENT_ID)
    expect(values).toMatchObject({ memberId: 'm4', amount: '1200', method: 'cash' })
    expect(idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('₹1,200.00 received from Anish.'))
  })

  it('refuses more than what is left before sending (scenario 3)', async () => {
    const user = userEvent.setup()
    open()
    const table = await screen.findByRole('table', { name: 'Participant collection' })
    await user.click(within(within(table).getByText('Ajith').closest('tr')).getByRole('button', { name: 'Record' }))
    const dialog = await screen.findByRole('dialog', { name: 'Record a contribution' })
    const amount = within(dialog).getByLabelText(/^Amount received now/)
    await user.clear(amount)
    await user.type(amount, '1500')
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }))
    expect(await within(dialog).findByText('That’s more than they still owe (₹1,000.00).')).toBeInTheDocument()
    expect(recordCollectionPayment).not.toHaveBeenCalled()
  })

  it('saves a payment as a draft while offline, never as received (scenario 10)', async () => {
    const user = userEvent.setup()
    open()
    const table = await screen.findByRole('table', { name: 'Participant collection' })
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    await user.click(within(within(table).getByText('Kumar').closest('tr')).getByRole('button', { name: 'Record' }))
    const dialog = await screen.findByRole('dialog', { name: 'Record a contribution' })
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }))
    await waitFor(() => expect(toast.info).toHaveBeenCalled())
    expect(recordCollectionPayment).not.toHaveBeenCalled()
    const pending = await screen.findByText('Pending sync')
    expect(pending.closest('li')).toHaveTextContent('Kumar')
    // The summary still shows only what the server recorded.
    const summary = screen.getByRole('region', { name: 'Collection summary' })
    expect(within(summary).getByText('Received').closest('[data-stat-card]')).toHaveTextContent('₹6,500.00')
  })

  it('reports quick entry per line and keeps the failed one (scenarios 4 and 5)', async () => {
    const user = userEvent.setup()
    vi.mocked(recordBulkCollection).mockResolvedValue({
      results: [
        { memberId: 'm3', status: 'recorded', message: null },
        { memberId: 'm4', status: 'failed', message: 'Anish has only ₹2,000.00 left to pay' },
      ],
      recordedCount: 1,
      recordedPaise: 100000,
    })
    open()
    await user.click(await screen.findByRole('button', { name: 'Quick entry' }))
    const dialog = await screen.findByRole('dialog', { name: 'Quick collection entry' })
    await user.type(within(dialog).getByLabelText('Receive now from Ajith'), '1000')
    await user.type(within(dialog).getByLabelText('Receive now from Anish'), '2000')
    await user.click(within(dialog).getByRole('button', { name: /^Record 2 payments/ }))
    await waitFor(() => expect(recordBulkCollection).toHaveBeenCalledTimes(1))
    const [, { items, method }] = vi.mocked(recordBulkCollection).mock.calls[0]
    expect(items.map((i) => [i.memberId, i.amount])).toEqual([
      ['m3', '1000'],
      ['m4', '2000'],
    ])
    expect(new Set(items.map((i) => i.idempotencyKey)).size).toBe(2)
    expect(method).toBe('cash')
    expect(await within(dialog).findByText('Anish has only ₹2,000.00 left to pay')).toBeInTheDocument()
    expect(within(dialog).getByText('Recorded')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Receive now from Ajith')).toHaveValue('')
    expect(within(dialog).getByLabelText('Receive now from Anish')).toHaveValue('2000')
    expect(toast.error).toHaveBeenCalled()
  })

  it('shows participants the screen without any recording actions', async () => {
    open('collections', 'participant', 'm4')
    const table = await screen.findByRole('table', { name: 'Participant collection' })
    expect(screen.queryByRole('button', { name: 'Record payment' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Quick entry' })).not.toBeInTheDocument()
    expect(within(table).queryByRole('button', { name: 'Record' })).not.toBeInTheDocument()
    // Only their own history opens.
    expect(
      within(within(table).getByText(/Anish/).closest('tr')).getByRole('button', { name: 'View' }),
    ).toBeInTheDocument()
    expect(within(within(table).getByText('Ajith').closest('tr')).queryByRole('button', { name: 'View' })).toBeNull()
  })

  it('explains when there is no collection', async () => {
    vi.mocked(getCollection).mockResolvedValue({ settings: null, fund: null, members: [] })
    open()
    expect(await screen.findByText('No initial collection')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Set up the collection' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/settings#collection`,
    )
  })

  it('shows an error with a retry', async () => {
    vi.mocked(getCollection).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(COLLECTION)
    const user = userEvent.setup()
    open()
    await user.click(await screen.findByRole('button', { name: /try again/i }))
    expect(await screen.findByRole('table', { name: 'Participant collection' })).toBeInTheDocument()
  })
})

describe('Collection payment history (mobile-first spec §8)', () => {
  const history = () => screen.getByRole('table', { name: 'Collection payments' })
  const rows = (table = history()) => within(table).getAllByRole('row').slice(1)
  const count = () => screen.getByText(/payments? ·/).closest('p')
  const cell = (row, header) => {
    const headers = within(row.closest('table'))
      .getAllByRole('columnheader')
      .map((h) => h.textContent)
    return row.cells[headers.indexOf(header)]
  }
  const openFilters = async (user) =>
    user.click(within(history().closest('section')).getByRole('button', { name: /^Filters/ }))

  it('shows every payment as its own row, a reversal kept and marked, and the received total', async () => {
    open()
    const table = await screen.findByRole('table', { name: 'Collection payments' })
    const all = rows(table)
    expect(all).toHaveLength(5)
    expect(cell(all[0], 'Participant')).toHaveTextContent('Bala')
    expect(cell(all[0], 'Date')).toHaveTextContent('3 Dec 2026')
    expect(cell(all[0], 'Method')).toHaveTextContent('UPI')
    // Phones get the date and method under the name instead of their columns.
    expect(cell(all[0], 'Participant')).toHaveTextContent('3 Dec 2026 · UPI')
    expect(cell(all[0], 'Amount')).toHaveTextContent('₹1,500.00')
    expect(cell(all[0], 'Details')).toHaveTextContent('Ref UPI-77')
    expect(cell(all[0], 'Details')).toHaveTextContent('first part')
    expect(cell(all[0], 'Recorded by')).toHaveTextContent('Siva')
    expect(cell(all[1], 'Recorded by')).toHaveTextContent('Arun')
    expect(within(cell(all[2], 'Amount')).getByText('Reversed')).toBeInTheDocument()
    expect(cell(all[2], 'Details')).toHaveTextContent('Reversed by Siva: “Entered twice”')
    expect(within(all[2]).queryByRole('button', { name: 'Reverse' })).not.toBeInTheDocument()
    expect(within(all[0]).getByRole('button', { name: 'Reverse' })).toBeInTheDocument()
    // Reversed money does not count.
    expect(count()).toHaveTextContent('5 payments · ₹6,500.00 received')
  })

  it('searches by participant and filters by method, dates and reversals', async () => {
    const user = userEvent.setup()
    open()
    await screen.findByRole('table', { name: 'Collection payments' })
    // Search stays in view; method, dates and reversals are behind Filters.
    expect(screen.queryByRole('combobox', { name: 'Method' })).not.toBeInTheDocument()
    await user.type(screen.getByRole('searchbox', { name: 'Search by participant' }), 'ajith')
    expect(rows()).toHaveLength(2)
    expect(count()).toHaveTextContent('2 payments · ₹1,000.00 received')

    await openFilters(user)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Method' }), 'cash')
    expect(rows()).toHaveLength(1)

    // Clearing the filters keeps the search.
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(rows()).toHaveLength(2)
    await user.clear(screen.getByRole('searchbox', { name: 'Search by participant' }))
    expect(rows()).toHaveLength(5)

    const card = history().closest('section')
    await user.type(within(card).getByLabelText('From'), '2026-12-01')
    await user.type(within(card).getByLabelText('To'), '2026-12-02')
    expect(rows()).toHaveLength(2)
    await user.click(screen.getByRole('switch', { name: 'Show reversed payments' }))
    expect(rows()).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search by participant' }), 'nobody')
    expect(screen.getByText('No payments match these filters.')).toBeInTheDocument()
  })

  it('corrects a payment by reversing it (organizer), never by deleting it', async () => {
    const user = userEvent.setup()
    open()
    const table = await screen.findByRole('table', { name: 'Collection payments' })
    await user.click(within(rows(table)[0]).getByRole('button', { name: 'Reverse' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reverse this payment?' })
    expect(dialog).toHaveTextContent('₹1,500.00 from Bala on 3 Dec 2026')
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument()
  })

  it('shows participants their own payments without a reverse action', async () => {
    vi.mocked(listCollectionPayments).mockResolvedValue(PAYMENTS.filter((p) => p.member_id === 'm3'))
    open('collections', 'participant', 'm3')
    const table = await screen.findByRole('table', { name: 'Collection payments' })
    expect(rows(table)).toHaveLength(2)
    expect(within(table).queryByRole('button', { name: 'Reverse' })).not.toBeInTheDocument()
  })

  it('has an empty state and an error with retry', async () => {
    vi.mocked(listCollectionPayments).mockResolvedValueOnce([])
    const first = open()
    expect(await screen.findByText('No collection payments recorded yet.')).toBeInTheDocument()
    first.unmount()

    const user = userEvent.setup()
    vi.mocked(listCollectionPayments).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(PAYMENTS)
    open()
    expect(await screen.findByText("Couldn't load the payment history")).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Try again' }).at(-1))
    expect(await screen.findByRole('table', { name: 'Collection payments' })).toBeInTheDocument()
  })
})

describe('Split page with an event fund (scenario 8)', () => {
  const balance = (memberId, name, contributedPaise, sharePaise, netPaise) => ({
    memberId,
    name,
    role: 'participant',
    status: 'active',
    hasAccount: true,
    contributedPaise,
    returnedPaise: 0,
    paidPaise: 0,
    sharePaise,
    sentPaise: 0,
    receivedPaise: 0,
    pendingOutPaise: 0,
    pendingInPaise: 0,
    netPaise,
  })

  it('recommends refunds from the fund first, then member payments', async () => {
    const user = userEvent.setup()
    // Fund holds ₹1,000: Siva +1,500, Arun +500, Ajith −1,000.
    vi.mocked(getCollection).mockResolvedValue({ ...COLLECTION, fund: { ...FUND, balancePaise: 100000 } })
    vi.mocked(getBalances).mockResolvedValue([
      balance('m1', 'Siva', 200000, 50000, 150000),
      balance('m2', 'Arun', 100000, 50000, 50000),
      balance('m3', 'Ajith', 0, 100000, -100000),
    ])
    vi.mocked(recordRefund).mockResolvedValue({ id: 'r1' })
    open('split')
    const refunds = await screen.findByRole('list', { name: 'Recommended refunds' })
    expect(within(refunds).getAllByRole('listitem')).toHaveLength(1)
    expect(within(refunds).getByText(/Event fund refunds you/)).toBeInTheDocument()
    const suggestions = screen.getByRole('list', { name: 'Suggested payments' })
    expect(within(suggestions).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText(/All nets add up to what the event fund holds \(₹1,000.00\)/)).toBeInTheDocument()

    await user.click(within(refunds).getByRole('button', { name: 'Record refund' }))
    const dialog = await screen.findByRole('dialog', { name: 'Refund from the event fund' })
    expect(within(dialog).getByLabelText(/^Amount/)).toHaveValue('1000.00')
    await user.click(within(dialog).getByRole('button', { name: 'Record refund' }))
    await waitFor(() => expect(recordRefund).toHaveBeenCalledTimes(1))
    expect(vi.mocked(recordRefund).mock.calls[0][1]).toMatchObject({ memberId: 'm1', amount: '1000.00' })
  })
})

describe('Split page: Event fund view', () => {
  it('shows the balance, how it adds up and every transaction', async () => {
    open('split?view=fund')
    const summary = await screen.findByRole('region', { name: 'Fund summary' })
    expect(within(summary).getAllByText('₹6,500.00').length).toBe(2) // balance and collections
    expect(screen.getByText('Closing balance')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument() // the parts add up
    expect(await screen.findByRole('table', { name: 'Fund transactions' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Record refund' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Adjustment' })).toBeInTheDocument()
  })

  it('flags a balance that its parts do not explain', async () => {
    vi.mocked(getCollection).mockResolvedValue({ ...COLLECTION, fund: { ...FUND, balancePaise: 640000 } })
    open('split?view=fund')
    expect(await screen.findByRole('alert')).toHaveTextContent('differ from the recorded balance by -₹100.00')
  })

  it('hides refunds and adjustments from participants', async () => {
    open('split?view=fund', 'participant', 'm3')
    await screen.findByRole('region', { name: 'Fund summary' })
    expect(screen.queryByRole('button', { name: 'Record refund' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Adjustment' })).not.toBeInTheDocument()
  })

  it('explains when the event has no fund', async () => {
    vi.mocked(getCollection).mockResolvedValue({ settings: null, fund: null, members: [] })
    open('split?view=fund')
    expect(await screen.findByRole('heading', { name: 'No event fund yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Set up the collection' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/settings#collection`,
    )
    expect(getFundLedger).not.toHaveBeenCalled()
  })
})
