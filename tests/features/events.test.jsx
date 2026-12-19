import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EventWorkspaceLayout } from '@/components/layout/EventWorkspaceLayout'
import { HeaderSearch } from '@/components/layout/HeaderSearch'
import CreateEventPage from '@/pages/events/CreateEventPage'
import EventDashboardPage from '@/pages/events/EventDashboardPage'
import EventSettingsPage from '@/pages/events/EventSettingsPage'
import HomePage from '@/pages/home/HomePage'
import { RequireEventMember } from '@/routes/RequireEventMember'
import { RequireEventRole } from '@/routes/RequireEventRole'
import {
  createEvent,
  deleteEvent,
  getCoverUrls,
  getEventSummary,
  listEventActivity,
  listEventMembers,
  listMyEvents,
  setEventCover,
  updateEventDetails,
  updateEventStatus,
} from '@/services/event.service'
import { getCollection } from '@/services/collection.service'
import { listExpenses } from '@/services/expense.service'
import { getMyMembership } from '@/services/member.service'
import { getMyPreferences, getMyProfile } from '@/services/profile.service'
import { getMyDashboard, getMyEventStats } from '@/services/report.service'
import { getBalances } from '@/services/settlement.service'
import { LocationProbe, renderRoutes } from '../test-utils'

vi.mock('@/services/event.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listMyEvents: vi.fn(),
  getEvent: vi.fn(),
  getEventSummary: vi.fn(),
  createEvent: vi.fn(),
  updateEventDetails: vi.fn(),
  updateEventStatus: vi.fn(),
  setEventCover: vi.fn(),
  removeEventCover: vi.fn(),
  getCoverUrls: vi.fn(),
  deleteEvent: vi.fn(),
  listEventMembers: vi.fn(),
  listEventActivity: vi.fn(),
}))
vi.mock('@/services/member.service', () => ({ getMyMembership: vi.fn() }))
vi.mock('@/services/profile.service', () => ({ getMyPreferences: vi.fn(), getMyProfile: vi.fn() }))
vi.mock('@/services/report.service', () => ({ getMyEventStats: vi.fn(), getMyDashboard: vi.fn() }))
vi.mock('@/services/collection.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getCollection: vi.fn(),
  getFundLedger: vi.fn(),
}))
vi.mock('@/services/expense.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listExpenses: vi.fn(),
}))
vi.mock('@/services/settlement.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getBalances: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const EVENT_ID = '44444444-4444-4444-8444-444444444444'

const EVENT = {
  id: EVENT_ID,
  name: 'Ooty Friends Trip',
  description: 'Hills and tea.',
  event_type: 'travel',
  location: 'Ooty',
  status: 'upcoming',
  currency: 'INR',
  budget: 25000.5,
  cover_image: null,
  start_date: '2099-01-10',
  end_date: '2099-01-14',
  require_expense_approval: true,
  created_at: '2026-12-17T10:00:00Z',
}

const LIST = [
  { ...EVENT, my_role: 'organizer', my_member_id: 'm1', member_count: 3, updated_at: EVENT.created_at },
  {
    ...EVENT,
    id: '55555555-5555-4555-8555-555555555555',
    name: 'Goa Wedding',
    event_type: 'wedding',
    location: 'Goa',
    status: 'completed',
    currency: 'USD',
    start_date: '2020-02-01',
    end_date: null,
    my_role: 'participant',
    member_count: 12,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
  },
]

const SUMMARY = {
  member_count: 3,
  approved_expense_total: 1000.5,
  approved_expense_count: 2,
  pending_expense_count: 1,
  pending_settlement_count: 0,
  expense_count: 3,
}

const GOA_ID = '55555555-5555-4555-8555-555555555555'

/** get_my_event_stats, mapped (report.service): one row per event, each in its own currency. */
const STATS = {
  uniquePeople: 13,
  events: [
    {
      eventId: EVENT_ID,
      currency: 'INR',
      memberCount: 3,
      collectionEnabled: true,
      collectedPaise: 400000,
      pendingCollectionPaise: 200000,
      expenseTotalPaise: 100050,
      expenseCount: 2,
      personalPaidPaise: 50050,
      fundPaidPaise: 50000,
      fundBalancePaise: 350000,
    },
    {
      eventId: GOA_ID,
      currency: 'USD',
      memberCount: 12,
      collectionEnabled: false,
      collectedPaise: 0,
      pendingCollectionPaise: 0,
      expenseTotalPaise: 250000,
      expenseCount: 5,
      personalPaidPaise: 250000,
      fundPaidPaise: 0,
      fundBalancePaise: null,
    },
  ],
}

const member = (memberId, name, receivedPaise) => ({
  memberId,
  name,
  role: 'participant',
  status: 'active',
  hasAccount: true,
  expectedPaise: 200000,
  isCustom: false,
  receivedPaise,
  refundedPaise: 0,
  adjustedInPaise: 0,
  adjustedOutPaise: 0,
  paymentCount: receivedPaise ? 1 : 0,
  lastPaymentDate: null,
})
const COLLECTION = {
  settings: { enabled: true, collectionType: 'fixed', defaultPaise: 200000, deadline: null, status: 'active' },
  fund: null,
  members: [member('m1', 'Test User', 200000), member('m2', 'Bob', 200000), member('m3', 'Eve', 0)],
}
const expense = (id, title, amount, status, category) => ({
  id,
  event_id: EVENT_ID,
  title,
  amount,
  status,
  expense_date: '2099-01-11',
  created_at: '2099-01-11T10:00:00Z',
  category_id: category.id,
  category,
  payments: [],
  splits: [],
})
const EXPENSES = [
  expense('e1', 'Hotel', 900, 'approved', { id: 'c1', name: 'Stay', icon: 'bed' }),
  expense('e2', 'Lunch', 100.5, 'approved', { id: 'c2', name: 'Food', icon: 'utensils' }),
  expense('e3', 'Snacks', 50, 'pending', { id: 'c2', name: 'Food', icon: 'utensils' }),
]

function membership(role) {
  return { id: 'm1', event_id: EVENT_ID, role, status: 'active', display_name: 'Test User', event: EVENT }
}

/** Top-level items only (each card has its own inner list). */
const cards = (list) => [...list.children]

const withProbe = (element) => (
  <>
    {element}
    <LocationProbe />
  </>
)

const routes = [
  {
    element: withProbe(<Outlet />),
    children: [
      { index: true, element: <HomePage /> },
      { path: 'events/create', element: <CreateEventPage /> },
      { path: 'unauthorized', element: <p>unauthorized page</p> },
      {
        path: 'events/:eventId',
        element: <RequireEventMember />,
        children: [
          {
            element: <EventWorkspaceLayout />,
            children: [
              { path: 'dashboard', element: <EventDashboardPage /> },
              { path: 'participants', element: <p>participants tab</p> },
              {
                element: <RequireEventRole roles={['organizer']} />,
                children: [{ path: 'settings', element: <EventSettingsPage /> }],
              },
            ],
          },
        ],
      },
    ],
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listMyEvents).mockResolvedValue(LIST)
  vi.mocked(getMyPreferences).mockResolvedValue({ defaultCurrency: 'INR', notificationPreferences: {} })
  vi.mocked(getCoverUrls).mockResolvedValue({})
  vi.mocked(getEventSummary).mockResolvedValue(SUMMARY)
  vi.mocked(getMyEventStats).mockResolvedValue(STATS)
  vi.mocked(getMyDashboard).mockResolvedValue({
    totals: [],
    categories: [],
    monthly: [],
    recentExpenses: [],
    pendingSettlements: [],
    recentActivity: [],
  })
  vi.mocked(getMyProfile).mockResolvedValue({ id: 'u', full_name: 'Test User', email: 't@example.com' })
  vi.mocked(getCollection).mockResolvedValue(COLLECTION)
  vi.mocked(listExpenses).mockResolvedValue(EXPENSES)
  vi.mocked(getBalances).mockResolvedValue([
    { memberId: 'm1', name: 'Test User', netPaise: 30000 },
    { memberId: 'm2', name: 'Bob', netPaise: -30000 },
    { memberId: 'm3', name: 'Eve', netPaise: 0 },
  ])
  vi.mocked(listEventMembers).mockResolvedValue([
    { id: 'm1', display_name: 'Test User', role: 'organizer', status: 'active' },
    { id: 'm2', display_name: 'Bob', role: 'admin', status: 'active' },
    { id: 'm3', display_name: 'Eve', role: 'participant', status: 'invited' },
  ])
  vi.mocked(listEventActivity).mockResolvedValue([
    {
      id: 'a1',
      activity_type: 'event_created',
      description: 'Test User created the event',
      created_at: new Date().toISOString(),
    },
  ])
})

describe('Landing page', () => {
  it('welcomes the user and shows event counts, with no money totals across events', async () => {
    renderRoutes(routes, { initialEntries: ['/'] })
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome to EventSplit' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create New Event' })).toHaveAttribute('href', '/events/create')
    const stats = screen.getByRole('region', { name: 'Overall statistics' })
    const card = async (label) => (await within(stats).findByText(label)).closest('div.rounded-xl')
    await screen.findByRole('list', { name: 'Events' }) // the event list has loaded
    expect(await card('Total Events')).toHaveTextContent(/Total Events\s*2/)
    expect(await card('Active Events')).toHaveTextContent(/Active Events\s*0/)
    expect(await card('Upcoming')).toHaveTextContent(/Upcoming\s*1/)
    expect(await card('Completed')).toHaveTextContent(/Completed\s*1/)
    // Money belongs to each event: it is on the event cards, never added up across events here.
    for (const label of [
      'Total Members',
      'Total Collected',
      'Total Expenses',
      'Pending Collection',
      'Remaining Event Fund',
    ])
      expect(within(stats).queryByText(label)).not.toBeInTheDocument()
  })

  it('lists My Events with their money, each opening its dashboard, then filters', async () => {
    renderRoutes(routes, { initialEntries: ['/'] })
    expect(screen.getByRole('heading', { name: 'My Events' })).toBeInTheDocument()
    const list = await screen.findByRole('list', { name: 'Events' })
    expect(cards(list)).toHaveLength(2)
    expect(screen.getByText('2 events')).toBeInTheDocument()
    const ooty = within(list).getByRole('link', { name: /Ooty Friends Trip/ })
    expect(ooty).toHaveAttribute('href', `/events/${EVENT_ID}/dashboard`)
    expect(within(ooty).getByText('Travel')).toBeInTheDocument()
    expect(within(ooty).getByText('Ooty')).toBeInTheDocument()
    expect(within(ooty).getByText('3 participants')).toBeInTheDocument()
    expect(await within(ooty).findByText('₹4,000.00')).toBeInTheDocument()
    expect(within(ooty).getByText('₹1,000.50')).toBeInTheDocument()
    expect(within(ooty).getByText('Upcoming')).toBeInTheDocument()

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search events' }), 'goa')
    expect(cards(list)).toHaveLength(1)
    expect(screen.getByText('1 of 2 events')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/?q=goa')

    await userEvent.click(screen.getByRole('radio', { name: 'Upcoming' }))
    expect(screen.getByText('No events match')).toBeInTheDocument()

    await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0])
    expect(cards(screen.getByRole('list', { name: 'Events' }))).toHaveLength(2)
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/)
  })

  it('searches by category and filters by status from the URL', async () => {
    renderRoutes(routes, { initialEntries: ['/?q=wedding'] })
    const list = await screen.findByRole('list', { name: 'Events' })
    expect(cards(list)).toHaveLength(1)
    expect(within(list).getByText('Goa Wedding')).toBeInTheDocument()
  })

  it('sorts by recently created first, by name on request', async () => {
    renderRoutes(routes, { initialEntries: ['/'] })
    const list = await screen.findByRole('list', { name: 'Events' })
    const names = () => cards(list).map((li) => li.querySelector('h3').textContent)
    expect(names()).toEqual(['Ooty Friends Trip', 'Goa Wedding'])
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'name')
    expect(names()).toEqual(['Goa Wedding', 'Ooty Friends Trip'])
  })

  it('switches between grid and list view and remembers it', async () => {
    renderRoutes(routes, { initialEntries: ['/'] })
    await screen.findByRole('list', { name: 'Events' })
    expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'List view' }))
    expect(screen.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true')
    expect(window.localStorage.getItem('eventsplit.events.view')).toBe('list')
  })

  it('shows an empty state with a create link when there are no events', async () => {
    vi.mocked(listMyEvents).mockResolvedValue([])
    vi.mocked(getMyEventStats).mockResolvedValue({ uniquePeople: 0, events: [] })
    renderRoutes(routes, { initialEntries: ['/'] })
    expect(await screen.findByText('No events yet')).toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    const links = screen.getAllByRole('link', { name: 'Create New Event' })
    expect(links[links.length - 1]).toHaveAttribute('href', '/events/create')
  })

  it('shows errors with a working retry', async () => {
    vi.mocked(listMyEvents).mockRejectedValueOnce(new Error('boom')).mockResolvedValue(LIST)
    vi.mocked(getMyEventStats).mockRejectedValueOnce(new Error('down')).mockResolvedValue(STATS)
    renderRoutes(routes, { initialEntries: ['/'] })
    expect(await screen.findByText("Couldn't load your events")).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('list', { name: 'Events' })).toBeInTheDocument()
    expect(await screen.findByText("Couldn't load each event's money")).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.queryByText("Couldn't load each event's money")).not.toBeInTheDocument())
  })
})

describe('CreateEventPage', () => {
  /** The form waits for the user's default currency (Settings). */
  async function openCreate() {
    renderRoutes(routes, { initialEntries: ['/events/create'] })
    await screen.findByLabelText(/Event name/)
  }

  it('starts in the default currency from Settings', async () => {
    vi.mocked(getMyPreferences).mockResolvedValue({ defaultCurrency: 'EUR', notificationPreferences: {} })
    await openCreate()
    expect(screen.getByLabelText(/^Currency/)).toHaveValue('EUR')
  })

  it('falls back to INR when the preference can’t load', async () => {
    vi.mocked(getMyPreferences).mockRejectedValue(new Error('column does not exist'))
    await openCreate()
    expect(screen.getByLabelText(/^Currency/)).toHaveValue('INR')
  })

  async function fillRequired() {
    await userEvent.type(screen.getByLabelText(/Event name/), 'Ooty Friends Trip')
    await userEvent.type(screen.getByLabelText(/Start date/), '2099-01-10')
    await userEvent.type(screen.getByLabelText(/End date/), '2099-01-14')
  }

  it('shows validation errors next to the fields and does not call the server', async () => {
    await openCreate()
    await userEvent.type(screen.getByLabelText(/Estimated budget/), '10.555')
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }))
    expect(await screen.findByText('Enter a name for the event.')).toBeInTheDocument()
    expect(screen.getByText('Choose a start date.')).toBeInTheDocument()
    expect(screen.getByText(/at most 2 decimals/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Event name/)).toHaveAttribute('aria-invalid', 'true')
    expect(createEvent).not.toHaveBeenCalled()
  })

  it('sends the initial collection settings and checks them first (collection spec §4)', async () => {
    vi.mocked(createEvent).mockResolvedValue({ ...EVENT })
    await openCreate()
    vi.mocked(getMyMembership).mockResolvedValue(membership('organizer'))
    await fillRequired()
    await userEvent.click(screen.getByLabelText('Enable initial collection'))
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }))
    expect(await screen.findByText('Enter an amount like 2000 or 2000.50.')).toBeInTheDocument()
    expect(createEvent).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText(/^Contribution per participant/), '2000')
    expect(screen.getByText(/Expected collection/)).toHaveTextContent('₹2,000.00')
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }))
    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1))
    expect(vi.mocked(createEvent).mock.calls[0][0].collection).toEqual({
      enabled: true,
      collectionType: 'fixed',
      defaultAmount: '2000',
      deadline: '',
    })
  })

  it('creates the event with a status from its dates and opens it', async () => {
    vi.mocked(createEvent).mockResolvedValue({ ...EVENT })
    await openCreate()
    vi.mocked(getMyMembership).mockResolvedValue(membership('organizer'))
    await fillRequired()
    await userEvent.type(screen.getByLabelText(/Estimated budget/), '25000.50')
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(`/events/${EVENT_ID}/dashboard`))
    const [values, options] = vi.mocked(createEvent).mock.calls[0]
    expect(values).toMatchObject({
      name: 'Ooty Friends Trip',
      startDate: '2099-01-10',
      endDate: '2099-01-14',
      budget: '25000.50',
      currency: 'INR',
      eventType: 'travel',
      requireExpenseApproval: true,
    })
    expect(options.status).toBe('upcoming')
    expect(options.requestId).toMatch(/^[0-9a-f-]{36}$/)
    expect(toast.success).toHaveBeenCalledWith('Event created.')
  })

  it('saves a draft, and reuses the same request id when retried', async () => {
    vi.mocked(createEvent)
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValue({ ...EVENT, status: 'draft' })
    await openCreate()
    vi.mocked(getMyMembership).mockResolvedValue(membership('organizer'))
    await fillRequired()
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Network down'))
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }))
    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(2))
    const [first, second] = vi.mocked(createEvent).mock.calls
    expect(first[1].status).toBe('draft')
    expect(second[1].requestId).toBe(first[1].requestId)
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Draft saved.'))
  })

  it('rejects a cover image of the wrong type before uploading', async () => {
    await openCreate()
    const input = screen.getByLabelText('Cover image')
    await userEvent.upload(input, new File(['x'], 'notes.gif', { type: 'image/gif' }), { applyAccept: false })
    expect(screen.getByText('Choose a JPEG, PNG or WebP image.')).toBeInTheDocument()
  })

  it('keeps the event and warns when only the cover upload fails', async () => {
    vi.mocked(createEvent).mockResolvedValue({ ...EVENT })
    vi.mocked(setEventCover).mockRejectedValue(new Error('Storage is down'))
    await openCreate()
    vi.mocked(getMyMembership).mockResolvedValue(membership('organizer'))
    await fillRequired()
    await userEvent.upload(screen.getByLabelText('Cover image'), new File(['x'], 'cover.png', { type: 'image/png' }))
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(`/events/${EVENT_ID}/dashboard`))
    expect(setEventCover).toHaveBeenCalledWith(EVENT_ID, expect.any(File))
    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining('Storage is down'))
  })
})

describe('Event dashboard', () => {
  it('shows the header, financial cards, charts and recent lists', async () => {
    vi.mocked(getMyMembership).mockResolvedValue(membership('organizer'))
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/dashboard`] })
    expect(await screen.findByRole('heading', { level: 1, name: 'Ooty Friends Trip' })).toBeInTheDocument()
    expect(screen.getByText('Your complete financial overview for this event.')).toBeInTheDocument()
    expect(screen.getByText('10 Jan 2099 – 14 Jan 2099')).toBeInTheDocument()

    const key = screen.getByRole('region', { name: 'Key figures' })
    const card = (region, label) => within(region).getByText(label).closest('div.rounded-xl')
    await within(key).findByText('₹4,000.00')
    await waitFor(() => expect(card(key, 'Total Collected')).toHaveTextContent('2 fully paid · 66.66% collected'))
    expect(card(key, 'Total Expenses')).toHaveTextContent('₹1,000.50')
    expect(card(key, 'Total Expenses')).toHaveTextContent('2 approved expenses · 1 pending')
    expect(card(key, 'Remaining Event Fund')).toHaveTextContent('₹3,500.00')
    expect(card(key, 'Total Members')).toHaveTextContent('3')
    expect(card(key, 'Total Members')).toHaveTextContent('2 fully paid · 1 pending')

    const more = screen.getByRole('region', { name: 'More figures' })
    expect(card(more, 'Pending Collection')).toHaveTextContent('₹2,000.00')
    expect(card(more, 'Total Personal Payments')).toHaveTextContent('₹500.50')
    await waitFor(() => expect(card(more, 'Outstanding Settlement')).toHaveTextContent('₹300.00'))
    expect(card(more, 'Average Per Participant')).toHaveTextContent('₹333.50')

    expect(await screen.findByRole('table', { name: 'Approved expenses by category' })).toHaveTextContent('Stay')
    expect(await screen.findByRole('table', { name: 'Participants by collection status' })).toHaveTextContent(
      'Unpaid1 person',
    )
    expect(within(screen.getByRole('list', { name: 'Recent expenses' })).getByText('Hotel')).toBeInTheDocument()
    const pending = screen.getByRole('list', { name: 'Pending collections' })
    expect(within(pending).getByText('Eve')).toBeInTheDocument()
    expect(within(pending).queryByText('Bob')).not.toBeInTheDocument()
    expect(await screen.findByText('Test User created the event')).toBeInTheDocument()
    expect(screen.getByText('₹25,000.50')).toBeInTheDocument()
  })

  it('offers the quick actions the role allows', async () => {
    vi.mocked(getMyMembership).mockResolvedValue(membership('organizer'))
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/dashboard`] })
    expect(await screen.findByRole('link', { name: 'Add Expense' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/expenses/create`,
    )
    expect(screen.getByRole('link', { name: 'Add Participant' })).toHaveAttribute(
      'href',
      `/events/${EVENT_ID}/participants?add=1`,
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Record Collection' }))
    expect(await screen.findByRole('dialog', { name: 'Record a contribution' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit event' })).toHaveAttribute('href', `/events/${EVENT_ID}/settings`)
  })

  it('hides managing actions from participants', async () => {
    vi.mocked(getMyMembership).mockResolvedValue(membership('participant'))
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/dashboard`] })
    expect(await screen.findByRole('link', { name: 'Add Expense' })).toBeInTheDocument()
    await screen.findByText('₹3,500.00')
    expect(screen.queryByRole('button', { name: 'Record Collection' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Add Participant' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit event' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Event Settings' })).not.toBeInTheDocument()
  })

  it('copes with an event without a collection or fund', async () => {
    vi.mocked(getMyMembership).mockResolvedValue(membership('organizer'))
    vi.mocked(getCollection).mockResolvedValue({ settings: null, fund: null, members: [] })
    vi.mocked(getMyEventStats).mockResolvedValue({
      uniquePeople: 3,
      events: [{ ...STATS.events[0], collectionEnabled: false, collectedPaise: 0, fundBalancePaise: null }],
    })
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/dashboard`] })
    const key = await screen.findByRole('region', { name: 'Key figures' })
    await waitFor(() => expect(within(key).getByText('No event fund')).toBeInTheDocument())
    expect(screen.getAllByText('This event has no initial collection.').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Record Collection' })).not.toBeInTheDocument()
  })

  it('shows an error with a retry when the totals fail', async () => {
    vi.mocked(getMyMembership).mockResolvedValue(membership('organizer'))
    vi.mocked(getMyEventStats).mockRejectedValueOnce(new Error('down')).mockResolvedValue(STATS)
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/dashboard`] })
    expect(await screen.findByText("Couldn't load the event totals")).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0])
    expect(await screen.findByRole('region', { name: 'Key figures' })).toBeInTheDocument()
  })

  it('sends non-organizers away from settings', async () => {
    vi.mocked(getMyMembership).mockResolvedValue(membership('admin'))
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/settings`] })
    expect(await screen.findByText('unauthorized page')).toBeInTheDocument()
  })
})

describe('Event settings', () => {
  async function openSettings() {
    vi.mocked(getMyMembership).mockResolvedValue(membership('organizer'))
    renderRoutes(routes, { initialEntries: [`/events/${EVENT_ID}/settings`] })
    return screen.findByRole('heading', { name: 'Event details' })
  }

  it('edits the details; Save is enabled only after a change', async () => {
    vi.mocked(updateEventDetails).mockResolvedValue({ ...EVENT, name: 'Ooty 2099' })
    await openSettings()
    const name = screen.getByLabelText(/Event name/)
    expect(name).toHaveValue('Ooty Friends Trip')
    expect(screen.getByLabelText(/Estimated budget/)).toHaveValue('25000.5')
    const save = screen.getByRole('button', { name: 'Save changes' })
    expect(save).toBeDisabled()
    await userEvent.clear(name)
    await userEvent.type(name, 'Ooty 2099')
    await userEvent.click(save)
    await waitFor(() =>
      expect(updateEventDetails).toHaveBeenCalledWith(EVENT_ID, expect.objectContaining({ name: 'Ooty 2099' })),
    )
    expect(toast.success).toHaveBeenCalledWith('Event updated.')
  })

  it('locks the currency once the event has expenses', async () => {
    await openSettings()
    await waitFor(() => expect(screen.getByLabelText(/Currency/)).toBeDisabled())
    expect(screen.getByText("The currency can't change once expenses have been added.")).toBeInTheDocument()
  })

  it('asks before cancelling the event', async () => {
    vi.mocked(updateEventStatus).mockResolvedValue({ ...EVENT, status: 'cancelled' })
    await openSettings()
    await userEvent.click(screen.getByRole('radio', { name: /Cancelled/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Update status' }))
    const dialog = await screen.findByRole('dialog', { name: 'Change the status?' })
    expect(updateEventStatus).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Change status' }))
    await waitFor(() => expect(updateEventStatus).toHaveBeenCalledWith(EVENT_ID, 'cancelled'))
  })

  it('deletes only after the event name is typed', async () => {
    vi.mocked(deleteEvent).mockResolvedValue(undefined)
    await openSettings()
    await userEvent.click(screen.getByRole('button', { name: 'Delete event' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete this event?' })
    const confirm = within(dialog).getByRole('button', { name: 'Delete forever' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByRole('textbox'), 'Ooty')
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByRole('textbox'), ' Friends Trip')
    await userEvent.click(confirm)
    await waitFor(() => expect(deleteEvent).toHaveBeenCalledWith(EVENT_ID, 'Ooty Friends Trip', null))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/))
  })
})

describe('HeaderSearch', () => {
  it("opens the landing page's event list with the query", async () => {
    renderRoutes(
      [
        { path: 'settings', element: withProbe(<HeaderSearch />) },
        { index: true, element: withProbe(<HeaderSearch />) },
      ],
      { initialEntries: ['/settings'] },
    )
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search your events' }), 'ooty{Enter}')
    expect(screen.getByTestId('location')).toHaveTextContent('/?q=ooty')
    expect(screen.getByRole('searchbox', { name: 'Search your events' })).toHaveValue('ooty')
  })
})
