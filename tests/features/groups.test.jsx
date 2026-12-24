import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AllEventsPage from '@/pages/events/AllEventsPage'
import { getCoverUrls, listMyEvents } from '@/services/event.service'
import {
  addGroupMembers,
  createGroup,
  deleteGroup,
  deleteSavedMember,
  getDirectory,
  getMemberImageUrls,
  removeGroupMember,
  updateGroup,
  updateSavedMember,
} from '@/services/group.service'
import { getMyPreferences, getMyProfile } from '@/services/profile.service'
import { DIRECTORY, EVENTS } from '../fixtures-groups'
import { TEST_USER, renderRoutes } from '../test-utils'

vi.mock('@/services/group.service', () => ({
  getDirectory: vi.fn(),
  getMemberImageUrls: vi.fn(),
  createGroup: vi.fn(),
  updateGroup: vi.fn(),
  deleteGroup: vi.fn(),
  addGroupMembers: vi.fn(),
  removeGroupMember: vi.fn(),
  updateSavedMember: vi.fn(),
  deleteSavedMember: vi.fn(),
}))
vi.mock('@/services/event.service', async (importOriginal) => ({
  ...(await importOriginal()),
  listMyEvents: vi.fn(),
  getCoverUrls: vi.fn(),
}))
vi.mock('@/services/profile.service', () => ({ getMyPreferences: vi.fn(), getMyProfile: vi.fn() }))
vi.mock('@/services/notification.service', () => ({
  countUnreadNotifications: vi.fn().mockResolvedValue(0),
  listNotifications: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

let user
function open(path) {
  const utils = renderRoutes([{ path: '/', element: <AllEventsPage /> }], { initialEntries: [path] })
  return { ...utils, search: () => utils.router.state.location.search }
}
const click = (name, scope = screen, role = 'button') => user.click(scope.getByRole(role, { name }))
const names = (list) =>
  within(list)
    .getAllByRole('heading', { level: 3 })
    .map((h) => h.textContent)
const dialog = (name) => screen.findByRole('dialog', { name })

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
  vi.mocked(getMyProfile).mockResolvedValue({ full_name: 'Test User', email: TEST_USER.email, phone: '9222222222' })
  vi.mocked(getMyPreferences).mockResolvedValue({ defaultCurrency: 'INR', notificationPreferences: {} })
})

describe('Groups tab', () => {
  it('shows each group as a card and opens its members', async () => {
    const { search } = open('/?tab=groups')
    const list = await screen.findByRole('list', { name: 'Groups' })
    expect(names(list)).toEqual(['Friends', 'Office'])
    const friends = within(list).getAllByRole('listitem')[0]
    expect(friends).toHaveTextContent('College')
    expect(friends).toHaveTextContent('3 members')
    expect(screen.getByRole('link', { name: /All members\s*5 saved/ })).toBeInTheDocument()

    await click('Friends', within(list), 'link')
    expect(search()).toBe('?tab=groups&group=g-friends')
    const members = await screen.findByRole('list', { name: 'Members' })
    expect(names(members)).toEqual(['Bala', 'Kumar', 'Mani'])
    expect(members).toHaveTextContent('+91 98765 43210')
    expect(members).toHaveTextContent('bala@example.com')
    expect(members).toHaveTextContent('Vegetarian')
    await waitFor(() => expect(members.querySelector('img')).toHaveAttribute('src', 'https://img.test/mani.png'))

    await click('All groups')
    expect(search()).toBe('?tab=groups')
    expect(await screen.findByRole('list', { name: 'Groups' })).toBeInTheDocument()
  })

  it('creates a group with a new member and a saved one, then opens it', async () => {
    vi.mocked(createGroup).mockResolvedValue({ id: 'g-new', name: 'Family' })
    const { search } = open('/?tab=groups')
    await user.click(await screen.findByRole('button', { name: 'Create Group' }))
    const form = within(await dialog('Create group'))
    await click('Create group', form)
    expect(await form.findByText('Enter a name for the group.')).toBeInTheDocument()
    await user.type(form.getByLabelText(/Group name/), 'office')
    await click('Create group', form)
    expect(await form.findByText('You already have a group called “office”.')).toBeInTheDocument()
    await user.clear(form.getByLabelText(/Group name/))
    await user.type(form.getByLabelText(/Group name/), 'Family')
    await user.type(form.getByLabelText('Description'), 'Home')
    await click('Home', form, 'radio')

    await click('New person', form)
    const adding = within(await dialog('Add manually'))
    await user.type(adding.getByLabelText(/Full name/), 'Amma')
    await user.type(adding.getByLabelText('Mobile number'), '9333333333')
    await user.type(adding.getByLabelText('Notes'), 'No nuts')
    await user.upload(adding.getByLabelText('Photo'), new File(['x'], 'amma.png', { type: 'image/png' }))
    await click('Add', adding)

    await click('Saved members', form)
    const saved = within(await dialog('Choose saved members'))
    await user.click(await saved.findByRole('checkbox', { name: 'Mani' }))
    await click('Review 1 member', saved)
    await click('Add 1 member', within(await dialog('Review members')))

    expect(form.getByText('2 members')).toBeInTheDocument()
    expect(createGroup).not.toHaveBeenCalled()
    await click('Create group', form)
    await waitFor(() => expect(createGroup).toHaveBeenCalledTimes(1))
    const [ownerId, values] = vi.mocked(createGroup).mock.calls[0]
    expect(ownerId).toBe(TEST_USER.id)
    expect(values).toMatchObject({ name: 'Family', description: 'Home', icon: 'house' })
    expect(values.requestId).toMatch(/^[0-9a-f-]{36}$/)
    expect(values.people).toMatchObject([
      { displayName: 'Amma', phone: '9333333333', notes: 'No nuts', photoFile: expect.any(File) },
      { displayName: 'Mani', profileId: 'p-mani' },
    ])
    await waitFor(() => expect(search()).toBe('?tab=groups&group=g-new'))
    expect(toast.success).toHaveBeenCalledWith('Family was created.')
  })

  it('adds, edits and removes members of a group', async () => {
    open('/?tab=groups&group=g-friends')
    vi.mocked(addGroupMembers).mockResolvedValue([{ full_name: 'Divya', added: true, created: true }])
    vi.mocked(updateSavedMember).mockResolvedValue({})
    vi.mocked(removeGroupMember).mockResolvedValue(1)

    await user.click(await screen.findByRole('button', { name: 'Add members' }))
    const adding = within(await dialog('Add to Friends'))
    // Someone surely in the group already is caught next to the field.
    await user.type(adding.getByLabelText(/Full name/), 'B')
    await user.type(adding.getByLabelText('Mobile number'), '09876543210')
    await click('Add', adding)
    expect(await adding.findByText('Bala is already added, with this number.')).toBeInTheDocument()
    expect(addGroupMembers).not.toHaveBeenCalled()
    await user.clear(adding.getByLabelText(/Full name/))
    await user.type(adding.getByLabelText(/Full name/), 'Divya')
    await user.clear(adding.getByLabelText('Mobile number'))
    await click('Add', adding)
    await waitFor(() => expect(addGroupMembers).toHaveBeenCalledTimes(1))
    expect(vi.mocked(addGroupMembers).mock.calls[0].slice(0, 2)).toEqual([TEST_USER.id, 'g-friends'])
    expect(vi.mocked(addGroupMembers).mock.calls[0][2]).toMatchObject([{ displayName: 'Divya' }])
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Divya was added to Friends.'))

    await click('More options for Kumar')
    await click('Edit member', screen, 'menuitem')
    const editing = within(await dialog('Edit member'))
    expect(editing.getByLabelText('Mobile number')).toHaveValue('9000000002')
    await user.type(editing.getByLabelText('Email'), 'bala@example.com')
    await click('Save changes', editing)
    expect(await editing.findByText('Bala already has this email.')).toBeInTheDocument()
    await user.clear(editing.getByLabelText('Email'))
    await user.type(editing.getByLabelText('Email'), 'kumar@example.com')
    await click('Save changes', editing)
    await waitFor(() => expect(updateSavedMember).toHaveBeenCalledTimes(1))
    expect(vi.mocked(updateSavedMember).mock.calls[0]).toMatchObject([
      TEST_USER.id,
      { profileId: 'p-kumar' },
      { displayName: 'Kumar', email: 'kumar@example.com' },
    ])

    await click('More options for Mani')
    await click('Remove from group', screen, 'menuitem')
    const asking = within(await dialog('Remove Mani from Friends?'))
    expect(asking.getByText(/stays in your saved members/)).toBeInTheDocument()
    await click('Remove', asking)
    await waitFor(() => expect(removeGroupMember).toHaveBeenCalledWith('g-friends', 'p-mani'))
  })

  it('renames and deletes a group, saying that events are not affected', async () => {
    vi.mocked(updateGroup).mockResolvedValue({})
    vi.mocked(deleteGroup).mockResolvedValue()
    const { search } = open('/?tab=groups&group=g-friends')
    await user.click(await screen.findByRole('button', { name: 'More options for Friends' }))
    await click('Rename or edit', screen, 'menuitem')
    const editing = within(await dialog('Edit group'))
    const name = editing.getByLabelText(/Group name/)
    expect(name).toHaveValue('Friends')
    await user.clear(name)
    await user.type(name, 'Best friends')
    await click('Save changes', editing)
    await waitFor(() => expect(updateGroup).toHaveBeenCalledTimes(1))
    expect(vi.mocked(updateGroup).mock.calls[0]).toMatchObject([
      TEST_USER.id,
      { id: 'g-friends' },
      { name: 'Best friends', description: 'College', icon: 'heart' },
    ])

    await click('More options for Friends')
    await click('Delete group', screen, 'menuitem')
    const asking = within(await dialog('Delete Friends?'))
    expect(asking.getByText(/events they're in keep them with all their payments and expenses/)).toBeInTheDocument()
    await click('Delete group', asking)
    await waitFor(() => expect(deleteGroup).toHaveBeenCalledWith(expect.objectContaining({ id: 'g-friends' })))
    await waitFor(() => expect(search()).toBe('?tab=groups'))
    expect(deleteSavedMember).not.toHaveBeenCalled()
  })

  it('lists everyone saved, with their groups, and deletes one from there', async () => {
    vi.mocked(deleteSavedMember).mockResolvedValue()
    open('/?tab=groups&group=all')
    const members = await screen.findByRole('list', { name: 'Members' })
    expect(names(members)).toEqual(['Bala', 'Kumar', 'Kumar', 'Mani', 'Solo Sam'])
    expect(within(members).getAllByRole('listitem')[0]).toHaveTextContent(/Friends.*Office/)
    await user.type(screen.getByRole('searchbox', { name: 'Search members' }), 'solo')
    expect(names(members)).toEqual(['Solo Sam'])
    await click('More options for Solo Sam')
    await click('Delete member', screen, 'menuitem')
    await click('Delete member', within(await dialog('Delete Solo Sam?')))
    await waitFor(() =>
      expect(deleteSavedMember).toHaveBeenCalledWith(expect.objectContaining({ profileId: 'p-solo' })),
    )
  })

  it('has an empty state, a missing group, and says so when the database is not updated yet', async () => {
    vi.mocked(getDirectory).mockResolvedValue({ profiles: [], groups: [] })
    const first = open('/?tab=groups')
    expect(await screen.findByText('No groups yet')).toBeInTheDocument()
    first.unmount()
    const second = open('/?tab=groups&group=gone')
    expect(await screen.findByText("That group isn't here")).toBeInTheDocument()
    second.unmount()
    vi.mocked(getDirectory).mockRejectedValue(Object.assign(new Error('nope'), { code: 'PGRST205' }))
    open('/?tab=groups')
    expect(await screen.findByRole('alert')).toHaveTextContent(/Apply the Supabase migrations/)
  })
})
