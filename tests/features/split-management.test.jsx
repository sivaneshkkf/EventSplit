import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SplitPage from '@/pages/splitting/SplitPage'
import { RequireEventMember } from '@/routes/RequireEventMember'
import { getCollection } from '@/services/collection.service'
import { listExpenses, updateExpense } from '@/services/expense.service'
import { getMyMembership, listMembers } from '@/services/member.service'
import { getBalances } from '@/services/settlement.service'
import { LocationProbe, renderRoutes } from '../test-utils'

vi.mock('@/services/member.service', () => ({ getMyMembership: vi.fn(), listMembers: vi.fn() }))
vi.mock('@/services/collection.service', () => ({ getCollection: vi.fn() }))
vi.mock('@/services/settlement.service', () => ({ getBalances: vi.fn(), listSettlements: vi.fn() }))
vi.mock('@/services/expense.service', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    validateReceiptFile: actual.validateReceiptFile,
    listExpenses: vi.fn(),
    createExpense: vi.fn(),
    updateExpense: vi.fn(),
    uploadReceipts: vi.fn(),
  }
})
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const EVENT_ID = '66666666-6666-4666-8666-666666666666'
const EVENT = { id: EVENT_ID, name: 'Ooty Trip', status: 'active', currency: 'INR', require_expense_approval: true }
const ROSTER = [
  { id: 'm1', display_name: 'Test User', role: 'organizer', status: 'active' },
  { id: 'm2', display_name: 'Bob', role: 'admin', status: 'active' },
  { id: 'm3', display_name: 'Carol', role: 'participant', status: 'active' },
]
const FOOD = { id: 'c-food', name: 'Food and Drinks', icon: 'utensils', is_default: true, created_by: null }
const expense = (extra) => ({
  event_id: EVENT_ID,
  description: null,
  notes: null,
  category_id: 'c-food',
  category: FOOD,
  expense_date: '2027-01-10',
  version: 3,
  attachment_count: 0,
  ...extra,
})
const EXPENSES = [
  expense({
    id: 'e1',
    title: 'Dinner',
    amount: 900,
    status: 'approved',
    submitted_by: 'm1',
    payments: [{ member_id: 'm1', amount: 900, source: 'member' }],
    splits: ['m1', 'm2', 'm3'].map((m) => ({ member_id: m, share_amount: 300, split_type: 'equal' })),
  }),
  expense({
    id: 'e2',
    title: 'Snacks',
    amount: 200,
    status: 'pending',
    submitted_by: 'm3',
    payments: [{ member_id: 'm3', amount: 200, source: 'member' }],
    splits: ['m2', 'm3'].map((m) => ({ member_id: m, share_amount: 100, split_type: 'equal' })),
  }),
]

const membership = (role, id) => ({ id, event_id: EVENT_ID, role, status: 'active', display_name: 'x', event: EVENT })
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
        children: [{ path: 'split', element: <SplitPage /> }],
      },
    ],
  },
]
function open(query = '', role = 'organizer', id = 'm1') {
  vi.mocked(getMyMembership).mockResolvedValue(membership(role, id))
  return renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/split?view=splits${query.replace('?', '&')}`] })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listMembers).mockResolvedValue(ROSTER)
  vi.mocked(listExpenses).mockResolvedValue(EXPENSES)
  vi.mocked(getBalances).mockResolvedValue([])
  vi.mocked(getCollection).mockResolvedValue({ settings: null, fund: null, members: [] })
})

describe('Split Management: expense splits', () => {
  it('lists each expense with how it is split', async () => {
    open()
    const table = await screen.findByRole('table', { name: 'Expense splits' })
    const dinner = within(table).getByText('Dinner').closest('tr')
    expect(within(dinner).getByText(/Split equally · 3 people · your share ₹300.00/)).toBeInTheDocument()
    expect(within(dinner).getByRole('button', { name: 'Change split of Dinner' })).toBeInTheDocument()
  })

  it('lets participants change only their own pending expense', async () => {
    open('', 'participant', 'm3')
    await screen.findByRole('table', { name: 'Expense splits' })
    expect(screen.queryByRole('button', { name: 'Change split of Dinner' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change split of Snacks' })).toBeInTheDocument()
  })

  it('changes who shares an expense, keeping the rest and the version', async () => {
    vi.mocked(updateExpense).mockResolvedValue({ id: 'e1', status: 'approved' })
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Change split of Dinner' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Share of Carol')).toHaveTextContent('₹300.00')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /Carol/ }))
    expect(within(dialog).getByLabelText('Share of Bob')).toHaveTextContent('₹450.00')
    expect(within(dialog).getByLabelText('Share of Carol')).toHaveTextContent('—')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save split' }))
    await waitFor(() => expect(updateExpense).toHaveBeenCalled())
    const [id, version, values] = vi.mocked(updateExpense).mock.calls[0]
    expect([id, version]).toEqual(['e1', 3])
    expect(values).toMatchObject({ title: 'Dinner', amount: '900.00', splitType: 'equal' })
    expect(values.payments).toEqual([{ memberId: 'm1', amount: '900.00' }])
    expect(values.splits.map((s) => s.memberId)).toEqual(['m1', 'm2'])
    expect(toast.success).toHaveBeenCalledWith('Split saved.')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByTestId('location')).not.toHaveTextContent('expense=')
  })

  it('blocks percentages that do not total 100', async () => {
    open('?expense=e1')
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Percent' }))
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Percent for Test User' }), '50')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Percent for Bob' }), '30')
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Percent for Carol' }), '10')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save split' }))
    expect(await within(dialog).findByText(/Percentages add up to 90.00%, not 100%/)).toBeInTheDocument()
    expect(updateExpense).not.toHaveBeenCalled()
  })

  it('shows the server error and keeps the dialog open', async () => {
    vi.mocked(updateExpense).mockRejectedValue({ code: 'P0001', message: 'This event is archived' })
    open('?expense=e1')
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /Carol/ }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save split' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('This event is archived'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('shows an empty state with no expenses', async () => {
    vi.mocked(listExpenses).mockResolvedValue([])
    open()
    expect(await screen.findByText('No expenses to split yet')).toBeInTheDocument()
  })
})
