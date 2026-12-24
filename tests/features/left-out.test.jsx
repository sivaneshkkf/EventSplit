import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LeftOutCard } from '@/features/expense-management/LeftOutCard'
import { BalanceList } from '@/features/settlement-management/BalanceList'
import { updateExpense } from '@/services/expense.service'
import { renderRoutes } from '../test-utils'

vi.mock('@/services/expense.service', async (importOriginal) => ({
  ...(await importOriginal()),
  updateExpense: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const EVENT = { id: 'ev1', name: 'Kodai', status: 'active', currency: 'INR' }
const ME = { id: 'p1', role: 'organizer', event: EVENT }
const OLD = Array.from({ length: 16 }, (_, i) => ({
  id: `p${i + 1}`,
  display_name: `Old ${i + 1}`,
  status: 'invited',
  created_at: '2026-12-21T19:00:00Z',
}))
const NEW = ['Mahara', 'Eben', 'Mohith', 'Vasanth'].map((n) => ({
  id: n,
  display_name: n,
  status: 'invited',
  created_at: '2026-12-24T13:16:00Z',
}))
const ROSTER = [...OLD, ...NEW]
const expense = (id, title, amount, people, extra) => ({
  id,
  title,
  amount,
  status: 'approved',
  version: 1,
  category_id: 'cat',
  expense_date: '2026-12-21',
  created_at: '2026-12-21T19:32:00Z',
  submitted_by: 'p1',
  payments: [{ member_id: null, amount, source: 'fund' }],
  splits: people.map((m) => ({ member_id: m.id, share_amount: amount / people.length, split_type: 'equal' })),
  ...extra,
})
const EXPENSES = [
  expense('e1', 'Room advance', 2000, OLD),
  expense('e2', 'Bus advance', 2000, OLD, { version: 4 }),
  expense('e3', 'Tea', 60, OLD.slice(0, 3)),
]
const show = (props) =>
  renderRoutes([{ path: '/', element: <LeftOutCard membership={ME} roster={ROSTER} expenses={EXPENSES} {...props} /> }])
const openDialog = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Add to expenses' }))
  return screen.findByRole('dialog', { name: 'Add people to expenses' })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(updateExpense).mockResolvedValue({ status: 'approved' })
})

describe('people added after the expenses', () => {
  it('are pointed out, and added to the expenses everyone else shares', async () => {
    show()
    expect(screen.getByRole('heading', { name: "Mahara, Eben and 2 more aren't in any expense" })).toBeInTheDocument()
    const dialog = await openDialog()
    expect(within(dialog).getByRole('checkbox', { name: 'Room advance' })).toBeChecked()
    expect(within(dialog).getByRole('checkbox', { name: 'Bus advance' })).toBeChecked()
    expect(within(dialog).getByRole('checkbox', { name: 'Tea' })).not.toBeChecked()
    expect(within(dialog).getAllByText(/16 → 20 people · ₹125.00 →/)).toHaveLength(2)
    expect(dialog).toHaveTextContent('Adds to the share of each person ticked: ₹200.00.')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Add to 2 expenses' }))
    await waitFor(() => expect(updateExpense).toHaveBeenCalledTimes(2))
    const [first, second] = vi.mocked(updateExpense).mock.calls
    expect(first.slice(0, 2)).toEqual(['e1', 1])
    expect(second.slice(0, 2)).toEqual(['e2', 4])
    expect(first[2].splits.map((s) => s.memberId)).toEqual(ROSTER.map((m) => m.id))
    expect(first[2]).toMatchObject({ title: 'Room advance', amount: '2000.00', splitType: 'equal' })
    expect(toast.success).toHaveBeenCalledWith('4 people added to 2 expenses. Shares are updated.')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('lets you leave someone out, or pick another expense', async () => {
    show()
    const dialog = await openDialog()
    const click = (name) => userEvent.click(within(dialog).getByRole('checkbox', { name }))
    for (const name of ['Mahara', 'Eben', 'Vasanth', 'Room advance', 'Bus advance']) await click(name)
    expect(within(dialog).getByRole('button', { name: 'Add to expenses' })).toBeDisabled()
    await click('Tea')
    expect(dialog).toHaveTextContent('3 → 4 people · ₹20.00 → ₹15.00 each')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add to 1 expense' }))
    await waitFor(() => expect(updateExpense).toHaveBeenCalledTimes(1))
    expect(vi.mocked(updateExpense).mock.calls[0][2].splits.map((s) => s.memberId)).toEqual([
      'p1',
      'p2',
      'p3',
      'Mohith',
    ])
    expect(toast.success).toHaveBeenCalledWith('1 person added to 1 expense. Shares are updated.')
  })

  it('says which expense was not changed, and keeps the dialog open', async () => {
    vi.mocked(updateExpense)
      .mockResolvedValueOnce({ status: 'approved' })
      .mockRejectedValueOnce({ code: 'P0001', message: 'Something is wrong with this one' })
    show()
    const dialog = await openDialog()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add to 2 expenses' }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("“Bus advance” wasn't changed: Something is wrong with this one"),
    )
    expect(toast.success).toHaveBeenCalledWith('4 people added to 1 expense. Shares are updated.')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it.each([
    ['a participant', { membership: { ...ME, role: 'participant' } }],
    ['a completed event', { membership: { ...ME, event: { ...EVENT, status: 'completed' } } }],
    ['an event without expenses', { expenses: [] }],
    ['an event where everyone is included', { roster: OLD }],
  ])('is not shown for %s', (_, props) => {
    show(props)
    expect(screen.queryByRole('region', { name: 'People without expenses' })).not.toBeInTheDocument()
  })

  it('still points at the older expenses after a new one includes everybody', async () => {
    const lunch = expense('e4', 'Lunch', 1000, ROSTER, { created_at: '2026-12-24T18:00:00Z' })
    show({ expenses: [lunch, ...EXPENSES], keepNoShare: true })
    expect(screen.getByRole('heading', { name: /are missing from some expenses/ })).toBeInTheDocument()
    const dialog = await openDialog()
    expect(within(dialog).queryByRole('checkbox', { name: 'Lunch' })).not.toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Add to 2 expenses' })).toBeEnabled()
  })

  it('stays on the Split page while someone has no share', () => {
    show({ keepNoShare: true })
    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument()
  })

  it('can be put away, and returns for someone added later', async () => {
    const first = show({ roster: [...OLD, NEW[0]] })
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    first.unmount()
    const second = show({ roster: [...OLD, NEW[0]] })
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    second.unmount()
    show()
    expect(screen.getByRole('region', { name: 'People without expenses' })).toBeInTheDocument()
  })
})

it('the split table says "No share", not "Settled", for someone in no expense', () => {
  const zero = { contributedPaise: 0, paidPaise: 0, returnedPaise: 0, sentPaise: 0, receivedPaise: 0 }
  const base = { ...zero, status: 'invited', pendingOutPaise: 0, pendingInPaise: 0 }
  const balances = [
    { ...base, memberId: 'x', name: 'Eben', sharePaise: 0, netPaise: 0 },
    { ...base, memberId: 'y', name: 'Asha', sharePaise: 5000, paidPaise: 5000, netPaise: 0 },
  ]
  renderRoutes([{ path: '/', element: <BalanceList balances={balances} currency="INR" meId="z" /> }])
  expect(screen.getByText('Eben').closest('tr')).toHaveTextContent(/No share$/)
  expect(screen.getByText('Asha').closest('tr')).toHaveTextContent(/Settled$/)
})
