import { onlineManager } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OfflineBanner } from '@/components/layout/OfflineBanner'
import { db } from '@/db/indexedDB'
import CreateExpensePage from '@/pages/expenses/CreateExpensePage'
import ExpensesPage from '@/pages/expenses/ExpensesPage'
import { RequireEventMember } from '@/routes/RequireEventMember'
import { createExpense, listCategories, listExpenses, updateExpense } from '@/services/expense.service'
import { getMyMembership, listMembers } from '@/services/member.service'
import { LocationProbe, renderRoutes, TEST_USER } from '../test-utils'

vi.mock('@/db/indexedDB', async () => {
  const { memoryTable: table } = await import('../memoryDb')
  return { db: { expenseDrafts: table(), collectionDrafts: table(), queryCache: table() } }
})
vi.mock('@/services/member.service', () => ({ getMyMembership: vi.fn(), listMembers: vi.fn() }))
vi.mock('@/services/collection.service', () => ({
  getCollection: vi.fn().mockResolvedValue({ settings: null, fund: null, members: [] }),
}))
vi.mock('@/services/expense.service', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    validateReceiptFile: actual.validateReceiptFile,
    listCategories: vi.fn(),
    listExpenses: vi.fn(),
    createExpense: vi.fn(),
    updateExpense: vi.fn(),
    uploadReceipts: vi.fn().mockResolvedValue({ failed: [] }),
    getReceiptUrls: vi.fn().mockResolvedValue({}),
  }
})
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }))

const EVENT_ID = '88888888-8888-4888-8888-888888888888'
const EVENT = { id: EVENT_ID, name: 'Munnar', status: 'active', currency: 'INR', require_expense_approval: false }
const ROSTER = [
  { id: 'm1', display_name: 'Test User', role: 'organizer', status: 'active' },
  { id: 'm2', display_name: 'Bob', role: 'participant', status: 'active' },
]
const CATEGORIES = [{ id: 'c-food', name: 'Food and Drinks', icon: 'utensils', is_default: true, created_by: null }]
const HOTEL = {
  id: 'e-hotel',
  event_id: EVENT_ID,
  title: 'Hotel',
  amount: 4000,
  expense_date: '2027-01-10',
  status: 'approved',
  version: 1,
  category_id: 'c-food',
  category: CATEGORIES[0],
  submitted_by: 'm1',
  payments: [{ member_id: 'm1', amount: 4000, source: 'member' }],
  splits: [
    { member_id: 'm1', share_amount: 2000 },
    { member_id: 'm2', share_amount: 2000 },
  ],
  attachment_count: 0,
  created_at: '2027-01-10T10:00:00Z',
}

const routes = [
  {
    element: (
      <>
        <OfflineBanner />
        <Outlet />
        <LocationProbe />
      </>
    ),
    children: [
      {
        path: 'events/:eventId',
        element: <RequireEventMember />,
        children: [
          { path: 'expenses', element: <ExpensesPage /> },
          { path: 'expenses/create', element: <CreateExpensePage /> },
        ],
      },
    ],
  },
]
const open = (path) => renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/${path}`] })

function setOnline(value) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value })
  act(() => {
    window.dispatchEvent(new Event(value ? 'online' : 'offline'))
  })
}

async function fillExpense(title, amount) {
  await screen.findByText(/Everyone shares it equally/)
  await userEvent.type(screen.getByLabelText(/^Title/), title)
  await userEvent.type(screen.getByLabelText(/^Amount [(]INR[)]/), amount)
  await userEvent.selectOptions(screen.getByLabelText(/^Category/), 'c-food')
}

const draft = (extra) => ({
  id: 'd1',
  eventId: EVENT_ID,
  userId: TEST_USER.id,
  values: { title: 'Boat ride', amount: '600', expenseDate: '2027-01-11', categoryId: 'c-food' },
  receipts: [],
  status: 'pending_sync',
  error: null,
  server: null,
  createdAt: '2027-01-11T10:00:00Z',
  syncedAt: null,
  ...extra,
})

beforeEach(() => {
  vi.clearAllMocks()
  db.expenseDrafts.rows.clear()
  vi.mocked(getMyMembership).mockResolvedValue({
    id: 'm1',
    event_id: EVENT_ID,
    role: 'organizer',
    status: 'active',
    event: EVENT,
  })
  vi.mocked(listMembers).mockResolvedValue(ROSTER)
  vi.mocked(listCategories).mockResolvedValue(CATEGORIES)
  vi.mocked(listExpenses).mockResolvedValue([HOTEL])
})
afterEach(() => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
  onlineManager.setOnline(true)
})

describe('offline expense creation (spec §16.1)', () => {
  it('saves an expense created offline on the device and lists it as waiting, outside the totals', async () => {
    open('expenses/create')
    await fillExpense('Boat ride', '600')
    setOnline(false)
    expect(screen.getByText(/You’re offline\./)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }))

    await waitFor(() => expect(toast.info).toHaveBeenCalled())
    expect(createExpense).not.toHaveBeenCalled()
    expect(screen.getByTestId('location')).toHaveTextContent(`/events/${EVENT_ID}/expenses`)
    const saved = await screen.findByRole('list', { name: 'Expenses saved on this device' })
    expect(within(saved).getByText('Boat ride')).toBeInTheDocument()
    expect(within(saved).getByText('Waiting to sync')).toBeInTheDocument()
    // The server list was never loaded on this "device", so it says so instead of showing a spinner forever.
    expect(screen.getByText('Not available offline yet')).toBeInTheDocument()
    const [stored] = await db.expenseDrafts.toArray()
    expect(stored).toMatchObject({ eventId: EVENT_ID, userId: TEST_USER.id, status: 'pending_sync' })
    expect(stored.id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('keeps the expense when the request can’t reach the server', async () => {
    vi.mocked(createExpense).mockRejectedValue(new TypeError('Failed to fetch'))
    open('expenses/create')
    await fillExpense('Tea', '90')
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }))
    await waitFor(() => expect(toast.info).toHaveBeenCalled())
    const [first] = vi.mocked(createExpense).mock.calls
    const [stored] = await db.expenseDrafts.toArray()
    expect(stored.id).toBe(first[2].expenseId) // the same id goes again, so it can't be created twice
  })

  it('syncs when the connection returns, with the same id, and refreshes the list', async () => {
    await db.expenseDrafts.put(draft())
    vi.mocked(createExpense).mockResolvedValue({
      id: 'd1',
      title: 'Boat ride',
      amount: 600,
      expense_date: '2027-01-11',
      status: 'approved',
      version: 1,
    })
    setOnline(false)
    open('expenses')
    expect(await screen.findByText('Waiting to sync')).toBeInTheDocument()
    expect(createExpense).not.toHaveBeenCalled()

    vi.mocked(listExpenses).mockResolvedValue([HOTEL, { ...HOTEL, id: 'd1', title: 'Boat ride', amount: 600 }])
    setOnline(true)
    await waitFor(() => expect(createExpense).toHaveBeenCalledTimes(1))
    expect(vi.mocked(createExpense).mock.calls[0][2]).toEqual({ expenseId: 'd1' })
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('1 expense saved offline is now synced.'))
    await waitFor(() =>
      expect(screen.queryByRole('list', { name: 'Expenses saved on this device' })).not.toBeInTheDocument(),
    )
    expect(within(screen.getByRole('table', { name: 'Expenses' })).getByText('Boat ride')).toBeInTheDocument()
  })

  it('shows both versions of a conflict and saves mine only against the version shown', async () => {
    await db.expenseDrafts.put(
      draft({
        status: 'conflict',
        server: {
          id: 'd1',
          title: 'Boat ride (shared)',
          amount: '800',
          expenseDate: '2027-01-11',
          status: 'approved',
          version: 2,
        },
      }),
    )
    vi.mocked(updateExpense).mockResolvedValue({
      id: 'd1',
      title: 'Boat ride',
      amount: 600,
      status: 'approved',
      version: 3,
    })
    const user = userEvent.setup()
    open('expenses')
    const saved = await screen.findByRole('list', { name: 'Expenses saved on this device' })
    expect(within(saved).getByText('Needs your choice')).toBeInTheDocument()
    await user.click(within(saved).getByRole('button', { name: 'Choose version' }))
    const dialog = await screen.findByRole('dialog', { name: 'This expense changed on the server' })
    expect(
      within(within(dialog).getByRole('region', { name: 'On the server (newer)' })).getByText('₹800.00'),
    ).toBeInTheDocument()
    expect(
      within(within(dialog).getByRole('region', { name: 'Saved on this device' })).getByText('₹600.00'),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Use my version' }))
    await waitFor(() =>
      expect(updateExpense).toHaveBeenCalledWith('d1', 2, expect.objectContaining({ title: 'Boat ride' })),
    )
    expect(toast.success).toHaveBeenCalledWith('Your version is saved.')
  })

  it('shows why the server refused one, with retry and discard', async () => {
    await db.expenseDrafts.put(draft({ status: 'failed', error: 'This event is completed: nothing can be added' }))
    const user = userEvent.setup()
    open('expenses')
    const saved = await screen.findByRole('list', { name: 'Expenses saved on this device' })
    expect(within(saved).getByText('This event is completed: nothing can be added')).toBeInTheDocument()
    // Totals are the server's only: ₹4,000 hotel, not the ₹600 waiting on the device
    // (total expenses, personal payments, and the row).
    expect(await screen.findAllByText('₹4,000.00')).toHaveLength(3)
    await user.click(within(saved).getByRole('button', { name: 'Discard' }))
    await waitFor(() =>
      expect(screen.queryByRole('list', { name: 'Expenses saved on this device' })).not.toBeInTheDocument(),
    )
    expect(await db.expenseDrafts.toArray()).toEqual([])
  })

  it('explains when an event was never opened on this device', async () => {
    setOnline(false)
    onlineManager.setOnline(false)
    open('expenses')
    expect(await screen.findByText(/This event hasn’t been opened on this device yet/)).toBeInTheDocument()
    expect(getMyMembership).not.toHaveBeenCalled()
  })
})
