import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CreateExpensePage from '@/pages/expenses/CreateExpensePage'
import EditExpensePage from '@/pages/expenses/EditExpensePage'
import ExpenseDetailsPage from '@/pages/expenses/ExpenseDetailsPage'
import ExpensesPage from '@/pages/expenses/ExpensesPage'
import { RequireEventMember } from '@/routes/RequireEventMember'
import {
  approveExpense,
  createExpense,
  getExpense,
  getReceiptUrls,
  listCategories,
  listExpenses,
  rejectExpense,
  updateExpense,
  uploadReceipts,
  voidExpense,
} from '@/services/expense.service'
import { getMyMembership, listMembers } from '@/services/member.service'
import { LocationProbe, renderRoutes } from '../test-utils'

vi.mock('@/services/member.service', () => ({ getMyMembership: vi.fn(), listMembers: vi.fn() }))
vi.mock('@/services/expense.service', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    validateReceiptFile: actual.validateReceiptFile,
    listCategories: vi.fn(),
    createCategory: vi.fn(),
    deleteCategory: vi.fn(),
    listExpenses: vi.fn(),
    getExpense: vi.fn(),
    createExpense: vi.fn(),
    updateExpense: vi.fn(),
    approveExpense: vi.fn(),
    rejectExpense: vi.fn(),
    voidExpense: vi.fn(),
    uploadReceipts: vi.fn(),
    removeReceipt: vi.fn(),
    getReceiptUrls: vi.fn(),
  }
})
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const EVENT_ID = '66666666-6666-4666-8666-666666666666'
const EVENT = { id: EVENT_ID, name: 'Ooty Trip', status: 'active', currency: 'INR', require_expense_approval: true }
const ROSTER = [
  { id: 'm1', display_name: 'Test User', role: 'organizer', status: 'active' },
  { id: 'm2', display_name: 'Bob', role: 'admin', status: 'active' },
  { id: 'm3', display_name: 'Carol', role: 'participant', status: 'active' },
  { id: 'm4', display_name: 'Ravi', role: 'participant', status: 'left' },
]
const CATEGORIES = [
  { id: 'c-food', name: 'Food and Drinks', icon: 'utensils', is_default: true, created_by: null },
  { id: 'c-hotel', name: 'Accommodation', icon: 'bed-double', is_default: true, created_by: null },
]
const base = {
  event_id: EVENT_ID,
  description: null,
  notes: null,
  approved_by: null,
  approved_at: null,
  version: 1,
  created_at: '2027-01-10T10:00:00Z',
  updated_at: '2027-01-10T10:00:00Z',
}
const EXPENSES = [
  {
    ...base,
    id: 'e1',
    title: 'Hotel',
    amount: 6000,
    category_id: 'c-hotel',
    category: CATEGORIES[1],
    expense_date: '2027-01-10',
    status: 'approved',
    submitted_by: 'm1',
    approved_by: 'm1',
    payments: [{ member_id: 'm1', amount: 6000 }],
    splits: ['m1', 'm2', 'm3'].map((m) => ({ member_id: m, share_amount: 2000, split_type: 'equal' })),
    attachment_count: 1,
  },
  {
    ...base,
    id: 'e2',
    title: 'Snacks',
    amount: 300.5,
    category_id: 'c-food',
    category: CATEGORIES[0],
    expense_date: '2027-01-11',
    status: 'pending',
    submitted_by: 'm3',
    payments: [{ member_id: 'm3', amount: 300.5 }],
    splits: [
      { member_id: 'm3', share_amount: 150.25, split_type: 'equal' },
      { member_id: 'm2', share_amount: 150.25, split_type: 'equal' },
    ],
    attachment_count: 0,
  },
]
const details = (expense) => ({ ...expense, attachments: [], approvals: [], revisions: [] })

function membership(role, id) {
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
      {
        path: 'events/:eventId',
        element: <RequireEventMember />,
        children: [
          { path: 'expenses', element: <ExpensesPage /> },
          { path: 'expenses/create', element: <CreateExpensePage /> },
          { path: 'expenses/:expenseId', element: <ExpenseDetailsPage /> },
          { path: 'expenses/:expenseId/edit', element: <EditExpensePage /> },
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
  vi.mocked(listCategories).mockResolvedValue(CATEGORIES)
  vi.mocked(listExpenses).mockResolvedValue(EXPENSES)
  vi.mocked(getReceiptUrls).mockResolvedValue({})
  vi.mocked(uploadReceipts).mockResolvedValue({ failed: [] })
})

describe('ExpensesPage', () => {
  it('lists expenses with payers, totals and status', async () => {
    open('expenses')
    const table = await screen.findByRole('table', { name: 'Expenses' })
    expect(within(table).getAllByRole('row').slice(1)).toHaveLength(2)
    const snacks = within(table).getByRole('link', { name: 'Snacks' }).closest('tr')
    expect(snacks.querySelector('a')).toHaveAttribute('href', `/events/${EVENT_ID}/expenses/e2`)
    // Phones read "Paid by Carol" under the title; wider screens have a Paid through column.
    expect(within(snacks).getByText(/Paid by Carol/)).toBeInTheDocument()
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent)
    expect(snacks.cells[headers.indexOf('Paid through')]).toHaveTextContent('Carol')
    expect(snacks.cells[headers.indexOf('Status')]).toHaveTextContent('Pending')
    // Total expenses (approved only), personal payments, and the row.
    expect(screen.getAllByText('₹6,000.00')).toHaveLength(3)
    const totals = screen.getByRole('region', { name: 'Expense totals' })
    expect(within(totals).getByText('Event fund').closest('div').parentElement).toHaveTextContent('₹0.00')
    expect(screen.getByText(/Waiting for approval:/).closest('p')).toHaveTextContent(
      'Waiting for approval: 1 expense (₹300.50) to review. They count once approved.',
    )
  })

  it('searches and filters', async () => {
    open('expenses')
    const table = await screen.findByRole('table', { name: 'Expenses' })
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search expenses' }), 'hot')
    expect(within(table).getAllByRole('row').slice(1)).toHaveLength(1)
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Search expenses' }))
    // Category, source, status, dates and "only mine" are behind Filters.
    expect(screen.queryByRole('combobox', { name: 'Status' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }))
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'pending')
    expect(within(screen.getByRole('table', { name: 'Expenses' })).getByText('Snacks')).toBeInTheDocument()
    expect(screen.queryByText('Hotel')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('Hotel')).toBeInTheDocument()
  })

  it('shows an empty state', async () => {
    vi.mocked(listExpenses).mockResolvedValue([])
    open('expenses')
    expect(await screen.findByText('No expenses recorded yet')).toBeInTheDocument()
  })
})

describe('CreateExpensePage', () => {
  async function fillBasics(amount = '900') {
    await screen.findByText(/Everyone shares it equally/)
    await userEvent.type(screen.getByLabelText(/^Title/), 'Dinner')
    await userEvent.type(screen.getByLabelText(/^Amount [(]INR[)]/), amount)
    await userEvent.selectOptions(screen.getByLabelText(/^Category/), 'c-food')
  }

  it('adds an expense shared equally by everyone, paid by you, with no split controls', async () => {
    vi.mocked(createExpense).mockResolvedValue({ id: 'new-id', status: 'approved' })
    open('expenses/create')
    await fillBasics('1000')
    // Ravi left the event, so 3 people share it
    expect(screen.getByText(/Everyone shares it equally \(3 people\)/)).toBeInTheDocument()
    expect(screen.getByText('₹333.33–₹333.34 each')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'People sharing this expense' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Percent' })).not.toBeInTheDocument()
    expect(screen.getByText(/change its split on the Split Management screen/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }))
    await waitFor(() => expect(createExpense).toHaveBeenCalled())
    const [eventId, values, { expenseId }] = vi.mocked(createExpense).mock.calls[0]
    expect(eventId).toBe(EVENT_ID)
    expect(expenseId).toMatch(/^[0-9a-f-]{36}$/)
    expect(values).toMatchObject({
      title: 'Dinner',
      amount: '1000',
      categoryId: 'c-food',
      splitType: 'equal',
      payments: [{ memberId: 'm1', amount: '1000' }],
    })
    expect(values.splits.map((s) => s.memberId)).toEqual(['m1', 'm2', 'm3'])
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(`/events/${EVENT_ID}/expenses/new-id`))
    expect(toast.success).toHaveBeenCalledWith('Expense added.')
  })

  it('blocks payers that do not add up', async () => {
    open('expenses/create')
    await fillBasics('1000')
    await userEvent.click(screen.getByRole('radio', { name: 'Several people' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Test User' }), '600')
    await userEvent.type(screen.getByRole('textbox', { name: 'Bob' }), '300')
    expect(screen.getByText(/₹900.00 covered · ₹100.00 left/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }))
    expect(await screen.findByText('What the payers paid must add up to the amount.')).toBeInTheDocument()
    expect(createExpense).not.toHaveBeenCalled()
  })

  it('tells participants their expense goes for approval', async () => {
    vi.mocked(createExpense).mockResolvedValue({ id: 'new-id', status: 'pending' })
    open('expenses/create', 'participant', 'm3')
    await fillBasics()
    expect(screen.getByText(/reviews it before it counts towards balances/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Expense sent for approval.'))
    expect(vi.mocked(createExpense).mock.calls[0][1].payments).toEqual([{ memberId: 'm3', amount: '900' }])
  })

  it('shows the server error and stays on the form', async () => {
    vi.mocked(createExpense).mockRejectedValue({
      code: 'P0001',
      message: 'This event is archived. Reopen it to change expenses',
    })
    open('expenses/create')
    await fillBasics()
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('This event is archived. Reopen it to change expenses'),
    )
    expect(screen.getByTestId('location')).toHaveTextContent('/expenses/create')
  })
})

describe('ExpenseDetailsPage', () => {
  it('lets a manager approve a pending expense they did not submit', async () => {
    vi.mocked(getExpense).mockResolvedValue(details(EXPENSES[1]))
    vi.mocked(approveExpense).mockResolvedValue({})
    open('expenses/e2', 'admin', 'm2')
    expect(await screen.findByText('This expense needs your review')).toBeInTheDocument()
    expect(screen.getAllByText('₹300.50').length).toBeGreaterThan(0)
    expect(screen.getByText('Bob')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(approveExpense).toHaveBeenCalledWith('e2', 1, null))
    expect(toast.success).toHaveBeenCalledWith('Expense approved.')
    expect(screen.queryByRole('button', { name: 'Void' })).not.toBeInTheDocument() // admins don't void
  })

  it('needs a reason to reject', async () => {
    vi.mocked(getExpense).mockResolvedValue(details(EXPENSES[1]))
    vi.mocked(rejectExpense).mockResolvedValue({})
    open('expenses/e2', 'organizer', 'm1')
    await userEvent.click(await screen.findByRole('button', { name: 'Reject' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }))
    expect(within(dialog).getByText('Say why, so they can fix it.')).toBeInTheDocument()
    expect(rejectExpense).not.toHaveBeenCalled()
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Personal snack')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }))
    await waitFor(() => expect(rejectExpense).toHaveBeenCalledWith('e2', 1, 'Personal snack'))
  })

  it('shows the submitter that it is waiting, with edit but no review', async () => {
    vi.mocked(getExpense).mockResolvedValue(details(EXPENSES[1]))
    open('expenses/e2', 'participant', 'm3')
    expect(await screen.findByText('Waiting for approval')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute('href', `/events/${EVENT_ID}/expenses/e2/edit`)
  })

  it('organizer voids with a reason', async () => {
    vi.mocked(getExpense).mockResolvedValue(details(EXPENSES[0]))
    vi.mocked(voidExpense).mockResolvedValue({})
    open('expenses/e1', 'organizer', 'm1')
    await userEvent.click(await screen.findByRole('button', { name: 'Void' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Duplicate')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Void expense' }))
    await waitFor(() => expect(voidExpense).toHaveBeenCalledWith('e1', 'Duplicate'))
  })

  it('links editors to Split Management to change the split', async () => {
    vi.mocked(getExpense).mockResolvedValue(details(EXPENSES[0]))
    open('expenses/e1', 'organizer', 'm1')
    expect(await screen.findByRole('link', { name: 'Change split' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/split?view=splits&expense=e1`,
    )
  })

  it('participants cannot change an approved expense of someone else', async () => {
    vi.mocked(getExpense).mockResolvedValue(details(EXPENSES[0]))
    open('expenses/e1', 'participant', 'm3')
    expect(await screen.findByText('Hotel')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Change split' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Void' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Attach receipt' })).not.toBeInTheDocument()
  })
})

describe('EditExpensePage', () => {
  it('saves with the version it was loaded with', async () => {
    vi.mocked(getExpense).mockResolvedValue(details({ ...EXPENSES[1], version: 4 }))
    vi.mocked(updateExpense).mockResolvedValue({ id: 'e2', status: 'pending' })
    open('expenses/e2/edit', 'participant', 'm3')
    const title = await screen.findByLabelText(/^Title/)
    expect(title).toHaveValue('Snacks')
    expect(screen.getByLabelText(/^Amount [(]INR[)]/)).toHaveValue('300.50')
    await userEvent.clear(title)
    await userEvent.type(title, 'Snacks and tea')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(updateExpense).toHaveBeenCalled())
    const [id, version, values] = vi.mocked(updateExpense).mock.calls[0]
    expect([id, version, values.title]).toEqual(['e2', 4, 'Snacks and tea'])
    expect(values.splits.map((s) => s.memberId).sort()).toEqual(['m2', 'm3'])
  })

  it('keeps the split and links to Split Management to change it', async () => {
    vi.mocked(getExpense).mockResolvedValue(details(EXPENSES[1]))
    open('expenses/e2/edit', 'participant', 'm3')
    expect(await screen.findByText(/Shared equally by 2 of 3 people/)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Split Management' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/split?view=splits&expense=e2`,
    )
  })

  it('stops an amount change that no longer fits a custom split', async () => {
    const custom = {
      ...EXPENSES[1],
      splits: [
        { member_id: 'm3', share_amount: 200.5, split_type: 'custom' },
        { member_id: 'm2', share_amount: 100, split_type: 'custom' },
      ],
    }
    vi.mocked(getExpense).mockResolvedValue(details(custom))
    open('expenses/e2/edit', 'organizer', 'm1')
    const amount = await screen.findByLabelText(/^Amount [(]INR[)]/)
    expect(screen.getByText(/Custom amounts between 2 people/)).toBeInTheDocument()
    await userEvent.clear(amount)
    await userEvent.type(amount, '400')
    await userEvent.click(screen.getByRole('radio', { name: 'Several people' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Carol' }), '400')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Change the split on Split Management first/)
    expect(updateExpense).not.toHaveBeenCalled()
  })

  it('refuses when the role or status does not allow editing', async () => {
    vi.mocked(getExpense).mockResolvedValue(details(EXPENSES[0]))
    open('expenses/e1/edit', 'participant', 'm3')
    expect(await screen.findByText("You can't edit this expense")).toBeInTheDocument()
  })
})
