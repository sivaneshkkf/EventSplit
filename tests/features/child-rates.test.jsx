import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AddMembersSection } from '@/features/groups/AddMembersSection'
import { ExpectedAmountModal } from '@/features/collection/CollectionModals'
import { ChildRateCard } from '@/features/participant-management/ChildRateCard'
import ParticipantsPage from '@/pages/participants/ParticipantsPage'
import { RequireEventMember } from '@/routes/RequireEventMember'
import { getCollection } from '@/services/collection.service'
import { listExpenses, updateExpense } from '@/services/expense.service'
import {
  addMembers,
  createInvitation,
  getMyMembership,
  listMembers,
  setEventChildRate,
  setMemberChild,
  updateMember,
} from '@/services/member.service'
import { getBalances } from '@/services/settlement.service'
import { renderRoutes } from '../test-utils'

vi.mock('@/services/join.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listJoinRequests: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/services/member.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getMyMembership: vi.fn(),
  listMembers: vi.fn(),
  addMembers: vi.fn(),
  createInvitation: vi.fn(),
  updateMember: vi.fn(),
  setMemberChild: vi.fn(),
  setEventChildRate: vi.fn(),
}))
vi.mock('@/services/collection.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getCollection: vi.fn(),
}))
vi.mock('@/services/expense.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listExpenses: vi.fn(),
  updateExpense: vi.fn(),
}))
vi.mock('@/services/settlement.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getBalances: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const EVENT_ID = '66666666-6666-4666-8666-666666666666'
const EVENT = { id: EVENT_ID, name: 'Kodai', status: 'active', currency: 'INR', child_rate: 50 }
const person = (id, display_name, extra = {}) => ({
  id,
  user_id: null,
  display_name,
  role: 'participant',
  status: 'invited',
  phone: null,
  email: null,
  created_at: '2026-12-20T09:00:00Z',
  is_child: false,
  child_rate: null,
  share_rate: 100,
  ...extra,
})
const ROSTER = [
  person('m1', 'Asha', { user_id: 'u1', role: 'organizer', status: 'active' }),
  person('m2', 'Bala'),
  person('m3', 'Kavi'),
]
const asChild = (id, rate, own = null) =>
  ROSTER.map((m) => (m.id === id ? { ...m, is_child: true, share_rate: rate, child_rate: own } : m))
const STAY = {
  id: 'e1',
  title: 'Stay',
  amount: 5000,
  status: 'approved',
  version: 3,
  category_id: 'cat',
  expense_date: '2026-12-21',
  created_at: '2026-12-21T09:00:00Z',
  submitted_by: 'm1',
  payments: [{ member_id: 'm1', amount: 5000, source: 'member' }],
  splits: ROSTER.map((m) => ({ member_id: m.id, share_amount: 1666.67, split_type: 'equal' })),
}
const membership = (role = 'organizer', event = EVENT) => ({
  id: 'm1',
  event_id: EVENT_ID,
  role,
  status: 'active',
  display_name: 'Asha',
  event,
})
const collection = (over = {}) => ({
  settings: { enabled: true, defaultPaise: 400000, collectionType: 'fixed', status: 'active' },
  fund: { balancePaise: 0 },
  members: ROSTER.map((m) => ({
    memberId: m.id,
    name: m.display_name,
    status: m.status,
    expectedPaise: 400000,
    receivedPaise: 0,
    refundedPaise: 0,
    isCustom: false,
    ...(m.id === 'm3' ? over : {}),
  })),
})
const routes = [
  {
    path: 'events/:eventId',
    element: <RequireEventMember />,
    children: [{ path: 'participants', element: <ParticipantsPage /> }],
  },
]
async function open(role) {
  vi.mocked(getMyMembership).mockResolvedValue(membership(role))
  renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/participants`] })
  return screen.findByRole('table', { name: 'Current participants' })
}
async function editKavi() {
  await userEvent.click(screen.getByRole('button', { name: 'Kavi' }))
  await userEvent.click(await screen.findByRole('button', { name: /Edit/ }))
  return screen.findByRole('dialog', { name: 'Edit Kavi' })
}

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  vi.mocked(listMembers).mockResolvedValue(ROSTER)
  vi.mocked(getCollection).mockResolvedValue(collection())
  vi.mocked(listExpenses).mockResolvedValue([])
  vi.mocked(getBalances).mockResolvedValue([])
  vi.mocked(updateExpense).mockResolvedValue({ status: 'approved' })
  vi.mocked(setMemberChild).mockResolvedValue({})
  vi.mocked(setEventChildRate).mockResolvedValue({})
})

describe('adding a child', () => {
  it('shows what they pay, sends the rate, and makes no invite link unless asked', async () => {
    vi.mocked(addMembers).mockResolvedValue([{ id: 'm9', display_name: 'Mia' }])
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Add participants' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add participants' })
    await userEvent.type(within(dialog).getByLabelText(/^Name/), 'Mia')
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Child' }))
    expect(dialog).toHaveTextContent('Collection: ₹2,000.00.')
    await userEvent.selectOptions(within(dialog).getByLabelText('What this child pays'), 'Free (0%)')
    expect(dialog).toHaveTextContent('New expenses leave them out. Collection: ₹0.00.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add participant' }))
    await waitFor(() => expect(addMembers).toHaveBeenCalledTimes(1))
    expect(vi.mocked(addMembers).mock.calls[0][1]).toEqual([
      expect.objectContaining({ displayName: 'Mia', isChild: true, childRate: 0 }),
    ])
    expect(createInvitation).not.toHaveBeenCalled()
  })

  it('lets an admin mark a child, but not set a rate for one', async () => {
    await open('admin')
    await userEvent.click(screen.getByRole('button', { name: 'Add participants' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add participants' })
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Child' }))
    expect(within(dialog).queryByLabelText('What this child pays')).not.toBeInTheDocument()
    expect(dialog).toHaveTextContent('They count as 50% of an adult')
  })
})

describe('making someone a child', () => {
  it('saves the rate, then asks before saved expenses change', async () => {
    vi.mocked(listExpenses).mockResolvedValue([STAY])
    await open()
    const dialog = await editKavi()
    expect(within(dialog).getByRole('button', { name: 'Save changes' })).toBeDisabled()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Child' }))
    vi.mocked(listMembers).mockResolvedValue(asChild('m3', 50))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    const question = await screen.findByRole('dialog', { name: 'Update saved expenses?' })
    expect(setMemberChild).toHaveBeenCalledWith('m3', { isChild: true, childRate: null })
    expect(updateMember).not.toHaveBeenCalled() // their details didn't change
    expect(updateExpense).not.toHaveBeenCalled()
    expect(question).toHaveTextContent('Kavi: ₹1,666.66 → ₹1,000.00')
    expect(question).toHaveTextContent('Each adult: ₹1,666.67 → ₹2,000.00')
    await userEvent.click(within(question).getByRole('button', { name: 'Update 1 expense' }))
    await waitFor(() => expect(updateExpense).toHaveBeenCalledTimes(1))
    const [id, version, values] = vi.mocked(updateExpense).mock.calls[0]
    expect([id, version, values.splitType]).toEqual(['e1', 3, 'weighted'])
    expect(values.splits.map((s) => [s.memberId, s.weight])).toEqual([
      ['m1', '1'],
      ['m2', '1'],
      ['m3', '0.5'],
    ])
    expect(toast.success).toHaveBeenCalledWith('Shares updated in 1 expense.')
  })

  it('asks nothing when no saved expense is affected', async () => {
    await open()
    const dialog = await editKavi()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Child' }))
    vi.mocked(listMembers).mockResolvedValue(asChild('m3', 50))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('Child · half')).toBeInTheDocument()
  })

  it('checks a typed percentage, and says when they already paid more', async () => {
    vi.mocked(getCollection).mockResolvedValue(collection({ receivedPaise: 400000 }))
    await open()
    const dialog = await editKavi()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Child' }))
    expect(dialog).toHaveTextContent('They already paid ₹4,000.00; the extra ₹2,000.00 is settled at the end.')
    await userEvent.selectOptions(within(dialog).getByLabelText('What this child pays'), 'Another percentage…')
    const field = within(dialog).getByLabelText('Percentage of an adult’s part')
    await userEvent.type(field, '140')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(await within(dialog).findByText('Enter a whole number from 0 to 100.')).toBeInTheDocument()
    expect(setMemberChild).not.toHaveBeenCalled()
    await userEvent.clear(field)
    await userEvent.type(field, '40')
    expect(dialog).toHaveTextContent('Collection: ₹1,600.00.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(setMemberChild).toHaveBeenCalledWith('m3', { isChild: true, childRate: '40' }))
  })

  it('is for the organizer only', async () => {
    await open('admin')
    const dialog = await editKavi()
    expect(within(dialog).queryByRole('radio', { name: 'Child' })).not.toBeInTheDocument()
  })
})

describe('the reminder card', () => {
  beforeEach(() => {
    vi.mocked(listMembers).mockResolvedValue(asChild('m3', 25, 25))
    vi.mocked(listExpenses).mockResolvedValue([STAY])
  })

  it('offers the new shares, and stays away after "Keep as they are"', async () => {
    await open()
    expect(
      await screen.findByRole('heading', { name: '1 saved expense doesn’t use the children’s rates' }),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Review shares' }))
    const question = await screen.findByRole('dialog', { name: 'Update saved expenses?' })
    await userEvent.click(within(question).getByRole('button', { name: 'Keep as they are' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.queryByText(/doesn’t use the children’s rates/)).not.toBeInTheDocument()
    expect(updateExpense).not.toHaveBeenCalled()
  })

  it('is not for participants', async () => {
    await open('participant')
    expect(screen.queryByRole('button', { name: 'Review shares' })).not.toBeInTheDocument()
  })
})

describe('the event’s rate', () => {
  it('is saved, then asks about expenses of the children who follow it', async () => {
    vi.mocked(listMembers).mockResolvedValue(asChild('m3', 50))
    vi.mocked(listExpenses).mockResolvedValue([STAY])
    renderRoutes([{ path: '/', element: <ChildRateCard membership={membership()} /> }])
    const save = screen.getByRole('button', { name: 'Save children’s rate' })
    expect(save).toBeDisabled()
    expect(screen.getByLabelText('Children pay')).toHaveValue('50')
    await waitFor(() => expect(listExpenses).toHaveBeenCalled())
    vi.mocked(listMembers).mockResolvedValue(asChild('m3', 0))
    await userEvent.selectOptions(screen.getByLabelText('Children pay'), 'Free (0%)')
    await userEvent.click(save)
    const question = await screen.findByRole('dialog', { name: 'Update saved expenses?' })
    expect(setEventChildRate).toHaveBeenCalledWith(EVENT_ID, 0)
    expect(question).toHaveTextContent('Kavi: ₹1,666.66 → free')
  })

  it('cannot change in a completed event', () => {
    renderRoutes([
      { path: '/', element: <ChildRateCard membership={membership('organizer', { ...EVENT, status: 'completed' })} /> },
    ])
    expect(screen.getByLabelText('Children pay')).toBeDisabled()
    expect(screen.getByText(/This event is completed/)).toBeInTheDocument()
  })
})

describe('smaller places', () => {
  it('a new event’s members can be marked as children', async () => {
    const onChild = vi.fn()
    const kavi = { id: 'x', displayName: 'Kavi' }
    renderRoutes([{ path: '/', element: <AddMembersSection people={[kavi]} onChild={onChild} /> }])
    await userEvent.click(screen.getByRole('button', { name: 'Kavi is a child', pressed: false }))
    expect(onChild).toHaveBeenCalledWith(kavi, true)
  })

  it('the expected amount goes back to the child’s rate, not the full default', () => {
    const member = { memberId: 'm3', name: 'Kavi', expectedPaise: 100000, receivedPaise: 0, isCustom: true }
    renderRoutes([
      { path: '/', element: <ExpectedAmountModal member={member} defaultPaise={400000} rate={50} onClose={vi.fn()} /> },
    ])
    expect(screen.getByRole('dialog')).toHaveTextContent('As a child (half) they pay ₹2,000.00')
    expect(screen.getByRole('button', { name: 'Use the child’s rate' })).toBeInTheDocument()
  })
})
