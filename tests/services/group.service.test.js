import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createEvent } from '@/services/event.service'
import {
  addGroupMembers,
  createGroup,
  deleteGroup,
  getDirectory,
  updateGroup,
  updateSavedMember,
} from '@/services/group.service'
import { requireSupabase } from '@/services/supabase'

vi.mock('@/services/supabase', () => ({ requireSupabase: vi.fn() }))

const OWNER = '11111111-1111-4111-8111-111111111111'
const png = (name = 'a.png') => new File(['x'], name, { type: 'image/png' })

let rpc, upload, remove, tables

beforeEach(() => {
  rpc = vi.fn().mockResolvedValue({ data: { group: { id: 'g1', name: 'Friends' }, members: [] }, error: null })
  upload = vi.fn().mockResolvedValue({ error: null })
  remove = vi.fn().mockResolvedValue({ error: null })
  tables = {}
  vi.mocked(requireSupabase).mockReturnValue({
    rpc,
    storage: { from: vi.fn(() => ({ upload, remove })) },
    from: (table) => ({ select: () => Promise.resolve(tables[table]) }),
  })
})

const args = (name) => rpc.mock.calls.find(([fn]) => fn === name)[1]

describe('groups', () => {
  it('reads people and groups, with who is in each', async () => {
    tables.member_profiles = { data: [{ id: 'p1' }], error: null }
    tables.member_groups = { data: [{ id: 'g1', name: 'A', members: [{ member_profile_id: 'p1' }] }], error: null }
    expect(await getDirectory()).toEqual({
      profiles: [{ id: 'p1' }],
      groups: [{ id: 'g1', name: 'A', memberIds: ['p1'] }],
    })
    tables.member_groups = { data: null, error: new Error('no') }
    await expect(getDirectory()).rejects.toThrow('no')
  })

  it('creates a group with its people and pictures in one call', async () => {
    const people = [
      { displayName: ' Bala ', phone: '9876543210', photoFile: png() },
      { displayName: 'Kumar', profileId: 'p2' },
    ]
    const group = await createGroup(OWNER, {
      name: ' Friends ',
      description: '',
      icon: 'heart',
      coverFile: png(),
      people,
      requestId: 'r1',
    })
    expect(group.id).toBe('g1')
    expect(rpc).toHaveBeenCalledTimes(1)
    const sent = args('create_member_group')
    expect(sent).toMatchObject({ p_name: 'Friends', p_description: null, p_icon: 'heart', p_request_id: 'r1' })
    expect(upload).toHaveBeenCalledTimes(2)
    const [cover, photo] = upload.mock.calls.map(([path]) => path)
    expect(cover).toMatch(new RegExp(`^${OWNER}/[0-9a-f-]{36}\\.png$`))
    expect(sent.p_cover_image).toBe(cover)
    expect(sent.p_members).toEqual([
      { full_name: 'Bala', phone: '9876543210', email: null, notes: null, avatar_path: photo },
      { full_name: 'Kumar', phone: null, email: null, notes: null, avatar_path: null, member_profile_id: 'p2' },
    ])
  })

  it('takes the pictures back when saving fails', async () => {
    rpc.mockResolvedValue({ data: null, error: new Error('Bad person') })
    await expect(addGroupMembers(OWNER, 'g1', [{ displayName: 'A', photoFile: png() }])).rejects.toThrow('Bad person')
    expect(remove).toHaveBeenCalledWith([upload.mock.calls[0][0]])
  })

  it('refuses a wrong file before uploading anything', async () => {
    const gif = new File(['x'], 'a.gif', { type: 'image/gif' })
    await expect(addGroupMembers(OWNER, 'g1', [{ displayName: 'A', photoFile: gif }])).rejects.toThrow(
      'JPEG, PNG or WebP',
    )
    expect(upload).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('keeps, replaces or removes the cover, clearing up the old file after saving', async () => {
    const group = { id: 'g1', coverPath: `${OWNER}/old.png` }
    await updateGroup(OWNER, group, { name: 'A', icon: 'users' })
    expect(rpc.mock.calls[0][1].p_cover_image).toBe(group.coverPath)
    expect(remove).not.toHaveBeenCalled()
    await updateGroup(OWNER, group, { name: 'A', icon: 'users', coverRemoved: true })
    expect(rpc.mock.calls[1][1].p_cover_image).toBeNull()
    expect(remove).toHaveBeenCalledWith([group.coverPath])
  })

  it('changes a saved member and deletes a group by id', async () => {
    const person = { profileId: 'p1', avatarPath: null }
    await updateSavedMember(OWNER, person, { displayName: ' B ', phone: '', email: '', notes: '' })
    expect(args('update_member_profile')).toEqual({
      p_member_profile_id: 'p1',
      p_full_name: 'B',
      p_phone: null,
      p_email: null,
      p_notes: null,
      p_avatar_path: null,
    })
    await deleteGroup({ id: 'g1', coverPath: null })
    expect(args('delete_member_group')).toEqual({ p_group_id: 'g1' })
    expect(remove).not.toHaveBeenCalled()
  })
})

describe('creating an event with members', () => {
  const values = {
    name: 'Ooty',
    eventType: 'travel',
    startDate: '2099-01-10',
    currency: 'INR',
    requireExpenseApproval: true,
  }
  const options = { requestId: 'r1', status: 'upcoming' }

  it('adds them in the same call, with the collection when there is one', async () => {
    const people = [{ displayName: 'Bala', phone: '98', profileId: 'p1', role: 'admin', notes: 'x' }]
    await createEvent({ ...values, people }, options)
    expect(rpc).toHaveBeenCalledTimes(1)
    const sent = args('create_event_with_members')
    expect(sent.p_collection).toBeNull()
    expect(sent.p_request_id).toBe('r1')
    expect(sent.p_members).toEqual([
      { display_name: 'Bala', phone: '98', email: null, role: 'participant', member_profile_id: 'p1' },
    ])
    rpc.mockClear()
    const collection = { enabled: true, collectionType: 'fixed', defaultAmount: '2000', deadline: '' }
    await createEvent({ ...values, people, collection }, options)
    expect(args('create_event_with_members').p_collection).toMatchObject({ enabled: true, default_amount: '2000.00' })
  })

  it('uses the same calls as before when nobody is added', async () => {
    await createEvent({ ...values, people: [] }, options)
    expect(rpc.mock.calls[0][0]).toBe('create_event')
    expect(rpc.mock.calls[0][1]).not.toHaveProperty('p_members')
  })
})
