import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Outlet } from 'react-router'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CreateEventPage from '@/pages/events/CreateEventPage'
import ParticipantsPage from '@/pages/participants/ParticipantsPage'
import { RequireEventMember } from '@/routes/RequireEventMember'
import { createEvent, getCoverUrls, listMyEvents } from '@/services/event.service'
import { getDirectory, getMemberImageUrls } from '@/services/group.service'
import { addMembers, getMyMembership, listMembers } from '@/services/member.service'
import { getMyPreferences, getMyProfile } from '@/services/profile.service'
import { DIRECTORY, EVENT_ID, EVENTS, member, ROSTER } from '../fixtures-groups'
import { TEST_USER, renderRoutes } from '../test-utils'

vi.mock('@/services/group.service', () => ({ getDirectory: vi.fn(), getMemberImageUrls: vi.fn() }))
vi.mock('@/services/event.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listMyEvents: vi.fn(),
  getCoverUrls: vi.fn(),
  createEvent: vi.fn(),
}))
vi.mock('@/services/join.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listJoinRequests: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/services/member.service', () => ({
  getMyMembership: vi.fn(),
  listMembers: vi.fn(),
  addMembers: vi.fn(),
  createInvitation: vi.fn(),
}))
vi.mock('@/services/profile.service', () => ({ getMyPreferences: vi.fn(), getMyProfile: vi.fn() }))
vi.mock('@/services/collection.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getCollection: vi.fn().mockResolvedValue({ settings: null, members: [] }),
}))
vi.mock('@/services/expense.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listExpenses: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/services/settlement.service', async (importOriginal) => ({
  ...(await importOriginal()),
  getBalances: vi.fn().mockResolvedValue([]),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const routes = [
  {
    element: <Outlet />,
    children: [
      { path: '/', element: <p>all events</p> },
      { path: 'events/create', element: <CreateEventPage /> },
      {
        path: 'events/:eventId',
        element: <RequireEventMember />,
        children: [{ path: 'participants', element: <ParticipantsPage /> }],
      },
    ],
  },
]

let user
function open(path) {
  const utils = renderRoutes(routes, { initialEntries: [path] })
  return { ...utils, search: () => utils.router.state.location.search }
}
const click = (name, scope = screen, role = 'button') => user.click(scope.getByRole(role, { name }))
const dialog = (name) => screen.findByRole('dialog', { name })
const box = (name, scope = screen) => scope.getByRole('checkbox', { name })

beforeEach(() => {
  vi.clearAllMocks()
  user = userEvent.setup({ delay: null })
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  URL.createObjectURL = vi.fn(() => 'blob:photo')
  URL.revokeObjectURL = vi.fn()
  vi.mocked(getDirectory).mockResolvedValue(DIRECTORY)
  vi.mocked(getMemberImageUrls).mockResolvedValue({ 'u/mani.png': 'https://img.test/mani.png' })
  vi.mocked(listMyEvents).mockResolvedValue(EVENTS)
  vi.mocked(getCoverUrls).mockResolvedValue({})
  vi.mocked(listMembers).mockResolvedValue(ROSTER)
  vi.mocked(getMyProfile).mockResolvedValue({ full_name: 'Test User', email: TEST_USER.email, phone: '9222222222' })
  vi.mocked(getMyPreferences).mockResolvedValue({ defaultCurrency: 'INR', notificationPreferences: {} })
  vi.mocked(getMyMembership).mockResolvedValue({
    id: 'm-me',
    event_id: EVENT_ID,
    role: 'organizer',
    status: 'active',
    display_name: 'Test User',
    event: EVENTS[0],
  })
})

describe('Create Event: add members', () => {
  async function openForm() {
    const utils = open('/events/create')
    await screen.findByLabelText(/Event name/)
    return utils
  }
  const added = () => screen.getByRole('list', { name: 'Members to add' })
  async function submit() {
    vi.mocked(createEvent).mockResolvedValue({ id: 'e-new', name: 'Ooty' })
    await user.type(screen.getByLabelText(/Event name/), 'Ooty')
    await user.type(screen.getByLabelText(/Start date/), '2099-01-10')
    await click('Create event')
    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1))
    return vi.mocked(createEvent).mock.calls[0][0].people
  }

  it('picks from several groups, counts a person in two groups once, and settles a shared name', async () => {
    await openForm()
    await click(/Select from Groups/)
    const picker = within(await dialog('Select from groups'))
    await user.click(await picker.findByRole('checkbox', { name: 'Everyone in Friends' }))
    expect(picker.getByText('3 selected')).toBeInTheDocument()
    expect(box('Everyone in Office', picker)).toBePartiallyChecked()
    await user.click(box('Everyone in Office', picker))
    // Bala is in both.
    expect(picker.getByText('4 selected')).toBeInTheDocument()
    await user.click(box('Mani', picker))
    expect(picker.getByText('3 selected')).toBeInTheDocument()

    await click('Review 3 members', picker)
    const review = within(await dialog('Review members'))
    expect(review.getByRole('status')).toHaveTextContent('1 possible duplicate to check.')
    const add = () => review.getByRole('button', { name: 'Add 3 members' })
    expect(add()).toBeDisabled()
    expect(review.getByText(/There's already a Kumar · 9000000002/)).toBeInTheDocument()
    await user.type(review.getByLabelText('Name in this event'), ' Office')
    expect(add()).toBeEnabled()
    await user.click(add())

    expect(
      within(added())
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      expect.stringContaining('Bala'),
      expect.stringContaining('Kumar'),
      expect.stringContaining('Kumar Office'),
    ])
    expect(screen.getByText('You + 3 members')).toBeInTheDocument()
  })

  it('counts them in the collection, shows who is in already, and sends who is left', async () => {
    await openForm()
    await click(/Select from Groups/)
    const picker = within(await dialog('Select from groups'))
    await user.click(await picker.findByRole('checkbox', { name: 'Everyone in Friends' }))
    await click('Review 3 members', picker)
    await click('Add 3 members', within(await dialog('Review members')))

    await user.click(screen.getByLabelText('Enable initial collection'))
    await user.type(screen.getByLabelText(/^Contribution per participant/), '1000')
    expect(screen.getByText(/Expected collection/)).toHaveTextContent('₹4,000.00')

    // Opening the groups again shows who is in already.
    await click(/Select from Groups/)
    const again = within(await dialog('Select from groups'))
    await user.click(await again.findByRole('button', { name: /^Friends/ }))
    expect(box('Bala', again)).toBeDisabled()
    expect(again.getAllByText('Already added').length).toBeGreaterThan(0)
    await click('Cancel', again)

    await click('Remove Mani')
    const people = await submit()
    expect(people.map((p) => [p.displayName, p.profileId])).toEqual([
      ['Bala', 'p-bala'],
      ['Kumar', 'p-kumar'],
    ])
  })

  it('has search, Select all and Clear selection in the groups', async () => {
    await openForm()
    await click(/Select from Groups/)
    const picker = within(await dialog('Select from groups'))
    await user.click(await picker.findByRole('button', { name: 'Select all' }))
    // Everyone saved, also who is in no group.
    expect(picker.getByText('5 selected')).toBeInTheDocument()
    await click('Clear selection', picker)
    expect(picker.getByText('0 selected')).toBeInTheDocument()
    await user.type(picker.getByRole('searchbox'), 'kum')
    expect(picker.getAllByRole('checkbox', { name: 'Kumar' })).toHaveLength(2)
    expect(picker.queryByRole('checkbox', { name: 'Bala' })).not.toBeInTheDocument()
    await click('Select all', picker)
    expect(picker.getByText('2 selected')).toBeInTheDocument()
  })

  it('copies people from an existing event, only their name and contact details', async () => {
    await openForm()
    await click(/Copy from Existing Event/)
    const picker = within(await dialog('Copy from an existing event'))
    await user.type(await picker.findByRole('searchbox', { name: 'Search events' }), 'kodai')
    expect(picker.queryByRole('button', { name: /Goa Wedding/ })).not.toBeInTheDocument()
    await click(/Kodaikanal Trip/, picker)
    await picker.findByRole('list', { name: 'Participants' })
    // Not me, and nobody who left.
    expect(picker.getAllByRole('checkbox').map((c) => c.getAttribute('aria-label'))).toEqual([
      'Bala K',
      'Priya',
      'Ravi',
    ])
    expect(picker.getByText(/No payments, expenses, settlements or roles/)).toBeInTheDocument()

    const confirm = picker.getByRole('button', { name: 'Confirm and Add Members' })
    expect(confirm).toBeDisabled()
    await click('Select all', picker)
    expect(picker.getByText('3 selected')).toBeInTheDocument()
    await click('Clear selection', picker)
    expect(picker.getByText('0 selected')).toBeInTheDocument()
    await user.type(picker.getByRole('searchbox', { name: 'Search participants' }), 'bala')
    await user.click(box('Bala K', picker))
    await user.clear(picker.getByRole('searchbox', { name: 'Search participants' }))
    await user.click(box('Ravi', picker))
    await user.click(confirm)

    expect(toast.success).toHaveBeenCalledWith('2 members added.')
    const people = await submit()
    expect(people).toEqual([
      {
        id: 'm-bala',
        profileId: 'p-bala',
        displayName: 'Bala K',
        phone: '98765 43210',
        email: '',
        source: 'Kodaikanal Trip',
      },
      {
        id: 'm-ravi',
        profileId: null,
        displayName: 'Ravi',
        phone: '9111111111',
        email: 'ravi@example.com',
        source: 'Kodaikanal Trip',
      },
    ])
  })

  it('says when an event only lets you copy names', async () => {
    await openForm()
    await click(/Copy from Existing Event/)
    const picker = within(await dialog('Copy from an existing event'))
    await user.click(await picker.findByRole('button', { name: /Goa Wedding/ }))
    expect(await picker.findByText(/Only names are copied/)).toBeInTheDocument()
    await click('Change event', picker)
    expect(await picker.findByRole('searchbox', { name: 'Search events' })).toBeInTheDocument()
  })

  it('leaves out sure duplicates when copying after picking a group, and says who', async () => {
    await openForm()
    await click(/Select from Groups/)
    const groups = within(await dialog('Select from groups'))
    await user.click(await groups.findByRole('checkbox', { name: 'Everyone in Friends' }))
    await click('Review 3 members', groups)
    await click('Add 3 members', within(await dialog('Review members')))
    vi.mocked(listMembers).mockResolvedValue([...ROSTER, member('m-dup', 'Ravi Kumar', { phone: '+91 91111 11111' })])
    await click(/Copy from Existing Event/)
    const picker = within(await dialog('Copy from an existing event'))
    await user.click(await picker.findByRole('button', { name: /Kodaikanal Trip/ }))
    expect(await picker.findByRole('checkbox', { name: 'Bala K' })).toBeDisabled()
    await click('Select all', picker)
    await click('Confirm and Add Members', picker)
    const review = within(await dialog('Review members'))
    expect(review.getByRole('region', { name: 'Left out as duplicates (1)' })).toHaveTextContent(
      'Ravi Kumar: Same phone number as Ravi, who is in this list',
    )
    await click('Add 2 members', review)
    expect(screen.getByText('You + 5 members')).toBeInTheDocument()
  })

  it('adds people by hand, one after another, and never you', async () => {
    await openForm()
    await click(/Add manually/)
    const adding = within(await dialog('Add manually'))
    await click('Add', adding)
    expect(await adding.findByText('Enter their name.')).toBeInTheDocument()
    await user.type(adding.getByLabelText(/Full name/), 'Someone')
    await user.type(adding.getByLabelText('Mobile number'), '+91 92222 22222')
    await click('Add', adding)
    expect(await adding.findByText('You are already added, with this number.')).toBeInTheDocument()
    await user.clear(adding.getByLabelText('Mobile number'))
    await click('Add and enter another', adding)
    await waitFor(() => expect(adding.getByLabelText(/Full name/)).toHaveValue(''))

    // A saved member has this name: the same person?
    await user.type(adding.getByLabelText(/Full name/), 'Solo Sam')
    await user.type(adding.getByLabelText('Email'), 'sam@example.com')
    await click('Add', adding)
    const review = within(await dialog('Review members'))
    expect(review.getByText(/You already saved someone called Solo Sam/)).toBeInTheDocument()
    await click('Back', review)
    expect(within(await dialog('Add manually')).getByLabelText('Email')).toHaveValue('sam@example.com')
    await click('Add', adding)
    await click('Yes, the same person', within(await dialog('Review members')))
    await click('Add 1 member', within(await dialog('Review members')))

    const people = await submit()
    expect(people).toMatchObject([
      { displayName: 'Someone', save: true },
      { displayName: 'Solo Sam', email: 'sam@example.com', profileId: 'p-solo', save: true },
    ])
  })
})

describe('Participants page: from groups or another event', () => {
  it('adds people from a group to an event that already exists', async () => {
    vi.mocked(addMembers).mockResolvedValue([{ id: 'n1', display_name: 'Mani' }])
    open(`/events/${EVENT_ID}/participants`)
    await user.click(await screen.findByRole('button', { name: 'From groups or events' }))
    const picker = within(await dialog('Add participants'))
    await user.click(await picker.findByRole('button', { name: /^Friends/ }))
    expect(box('Bala', picker)).toBeDisabled()
    await user.click(box('Mani', picker))
    await click('Review 1 member', picker)
    await click('Add 1 member', within(await dialog('Review members')))
    await waitFor(() => expect(addMembers).toHaveBeenCalledTimes(1))
    expect(vi.mocked(addMembers).mock.calls[0]).toMatchObject([
      EVENT_ID,
      [{ displayName: 'Mani', profileId: 'p-mani' }],
    ])
    expect(toast.success).toHaveBeenCalledWith('Mani was added.')
  })

  it('keeps the dialog open when the server refuses', async () => {
    vi.mocked(addMembers).mockRejectedValue(
      Object.assign(new Error('Mani is already in this event'), { code: 'P0001' }),
    )
    open(`/events/${EVENT_ID}/participants`)
    await user.click(await screen.findByRole('button', { name: 'From groups or events' }))
    const picker = within(await dialog('Add participants'))
    await click('From an event', picker, 'radio')
    // Not the event we're in.
    expect(await picker.findByRole('button', { name: /Goa Wedding/ })).toBeInTheDocument()
    expect(picker.queryByRole('button', { name: /Kodaikanal Trip/ })).not.toBeInTheDocument()
    await click('Groups', picker, 'radio')
    await user.click(await picker.findByRole('button', { name: /^Friends/ }))
    await user.click(box('Mani', picker))
    await click('Review 1 member', picker)
    await click('Add 1 member', within(await dialog('Review members')))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Mani is already in this event'))
    expect(await dialog('Review members')).toBeInTheDocument()
  })
})
