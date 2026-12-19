import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CollectionPage from '@/pages/collection/CollectionPage'
import EventFundPage from '@/pages/collection/EventFundPage'
import BalancesPage from '@/pages/splitting/BalancesPage'
import { RequireEventMember } from '@/routes/RequireEventMember'
import {
  getCollection,
  getFundLedger,
  getMemberHistory,
  recordBulkCollection,
  recordCollectionPayment,
  recordRefund,
} from '@/services/collection.service'
import { getMyMembership, listMembers } from '@/services/member.service'
import { getBalances, listSettlements } from '@/services/settlement.service'
import { renderRoutes } from '../test-utils'

vi.mock('@/services/member.service', () => ({ getMyMembership: vi.fn(), listMembers: vi.fn() }))
vi.mock('@/services/settlement.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getBalances: vi.fn(),
  listSettlements: vi.fn(),
}))
vi.mock('@/services/collection.service', () => ({
  getCollection: vi.fn(),
  getFundLedger: vi.fn(),
  getMemberHistory: vi.fn(),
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
          { path: 'fund', element: <EventFundPage /> },
          { path: 'splits', element: <BalancesPage /> },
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
})
afterEach(() => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})

describe('CollectionPage', () => {
  it('shows the overview, progress and each participant (scenario 1)', async () => {
    open()
    const overview = await screen.findByRole('region', { name: 'Collection overview' })
    expect(within(overview).getByText('₹12,000.00')).toBeInTheDocument()
    expect(within(overview).getAllByText('₹6,500.00').length).toBeGreaterThan(0)
    expect(within(overview).getByText('₹5,500.00')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Collection progress' })).toHaveAttribute('aria-valuenow', '54.16')
    const table = screen.getByRole('table', { name: 'Participant collection' })
    const ajith = within(table).getByText('Ajith').closest('tr')
    expect(within(ajith).getByText('Partial')).toBeInTheDocument()
    expect(within(ajith).getAllByText('₹1,000.00')).toHaveLength(2)
    // The fund's details moved to the Event Fund page; the collection links to it.
    expect(screen.getByRole('link', { name: 'Open event fund' })).toHaveAttribute('href', `/events/${EVENT_ID}/fund`)
    expect(getFundLedger).not.toHaveBeenCalled()
  })

  it('filters to the unpaid participants', async () => {
    const user = userEvent.setup()
    open()
    const table = await screen.findByRole('table', { name: 'Participant collection' })
    await user.selectOptions(screen.getByLabelText('Status'), 'unpaid')
    const names = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.cells[0].textContent)
    expect(names).toEqual(['Anish', 'Kumar'])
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
    // The overview still shows only what the server recorded.
    expect(screen.getByRole('progressbar', { name: 'Collection progress' })).toHaveAttribute('aria-valuenow', '54.16')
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
      `/events/${EVENT_ID}/settings`,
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

describe('BalancesPage with an event fund (scenario 8)', () => {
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
    open('splits')
    const refunds = await screen.findByRole('list', { name: 'Recommended refunds' })
    expect(within(refunds).getAllByRole('listitem')).toHaveLength(1)
    expect(within(refunds).getByText(/Event fund refunds you/)).toBeInTheDocument()
    const suggestions = screen.getByRole('list', { name: 'Suggested payments' })
    expect(within(suggestions).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText(/All balances add up to what the event fund holds/)).toBeInTheDocument()

    await user.click(within(refunds).getByRole('button', { name: 'Record refund' }))
    const dialog = await screen.findByRole('dialog', { name: 'Refund from the event fund' })
    expect(within(dialog).getByLabelText(/^Amount/)).toHaveValue('1000.00')
    await user.click(within(dialog).getByRole('button', { name: 'Record refund' }))
    await waitFor(() => expect(recordRefund).toHaveBeenCalledTimes(1))
    expect(vi.mocked(recordRefund).mock.calls[0][1]).toMatchObject({ memberId: 'm1', amount: '1000.00' })
  })
})

describe('EventFundPage', () => {
  it('shows the balance, how it adds up and every transaction', async () => {
    open('fund')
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
    open('fund')
    expect(await screen.findByRole('alert')).toHaveTextContent('differ from the recorded balance by -₹100.00')
  })

  it('hides refunds and adjustments from participants', async () => {
    open('fund', 'participant', 'm3')
    await screen.findByRole('region', { name: 'Fund summary' })
    expect(screen.queryByRole('button', { name: 'Record refund' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Adjustment' })).not.toBeInTheDocument()
  })

  it('explains when the event has no fund', async () => {
    vi.mocked(getCollection).mockResolvedValue({ settings: null, fund: null, members: [] })
    open('fund')
    expect(await screen.findByRole('heading', { name: 'No event fund yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Set up the collection' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/settings`,
    )
    expect(getFundLedger).not.toHaveBeenCalled()
  })
})
