import { describe, expect, it } from 'vitest'
import {
  buildDirectory,
  matchesPerson,
  parsePeopleLines,
  peopleFromRoster,
  reviewPeople,
  sameReason,
  searchGroups,
  skippedText,
  toGroupMemberPayload,
  toParticipantPayload,
} from '@/features/groups/peopleRules'

const saved = (id, displayName, phone = '', email = '') => ({ id, profileId: id, displayName, phone, email })
const typed = (id, displayName, phone = '', email = '', more = {}) => ({ id, displayName, phone, email, ...more })
const BALA = saved('p1', 'Bala', '+91 98765 43210', 'bala@example.com')
const KUMAR = saved('p2', 'Kumar')
const MANI = saved('p3', 'Mani', '9000000001')
const SAVED = [BALA, KUMAR, MANI]

describe('buildDirectory', () => {
  const data = {
    profiles: [
      { id: 'p2', full_name: 'Kumar', phone: null, email: null, avatar_path: null, notes: null },
      { id: 'p1', full_name: 'Bala', phone: '98', email: 'b@x.com', avatar_path: 'u/b.png', notes: 'Vegan' },
    ],
    groups: [
      { id: 'g2', name: 'Office', icon: 'briefcase', cover_image: 'u/o.png', memberIds: ['p1'] },
      { id: 'g1', name: 'Friends', description: 'College', icon: 'heart', memberIds: ['p2', 'p1', 'gone'] },
    ],
  }

  it('puts people into their groups, sorted, with picture links', () => {
    const { people, groups } = buildDirectory(data, { 'u/b.png': 'https://b', 'u/o.png': 'https://o' })
    expect(people.map((p) => p.displayName)).toEqual(['Bala', 'Kumar'])
    expect(people[0]).toMatchObject({ avatarUrl: 'https://b', notes: 'Vegan', groupNames: ['Friends', 'Office'] })
    expect(groups.map((g) => g.name)).toEqual(['Friends', 'Office'])
    expect(groups[0].members.map((p) => p.displayName)).toEqual(['Bala', 'Kumar'])
    expect(groups[1].coverUrl).toBe('https://o')
  })

  it('is empty before the data arrives', () => {
    expect(buildDirectory(undefined)).toEqual({ people: [], groups: [] })
  })

  it('searches groups by name and by member, by number in any spacing', () => {
    const { groups } = buildDirectory(data)
    expect(searchGroups(groups, '')).toBe(groups)
    expect(searchGroups(groups, 'off').map((g) => g.name)).toEqual(['Office'])
    const byMember = searchGroups(groups, 'kum')
    expect(byMember.map((g) => g.name)).toEqual(['Friends'])
    expect(byMember[0].matching.map((p) => p.displayName)).toEqual(['Kumar'])
    expect(matchesPerson(BALA, '9876543')).toBe(true)
    expect(matchesPerson(BALA, '11')).toBe(false)
  })
})

describe('who is the same person', () => {
  it('goes by saved member, email or mobile number, never by name alone', () => {
    expect(sameReason(BALA, { ...BALA, displayName: 'B' })).toBe('saved')
    expect(sameReason(BALA, typed('t', 'X', '', 'BALA@example.com '))).toBe('email')
    expect(sameReason(BALA, typed('t', 'X', '098765-43210'))).toBe('phone')
    expect(sameReason(KUMAR, typed('t', 'Kumar'))).toBeNull()
  })
})

describe('reviewPeople for an event', () => {
  const review = (incoming, options) => reviewPeople(incoming, { saved: SAVED, ...options })

  it('leaves out sure duplicates, whichever list they come from', () => {
    const result = review([BALA, typed('m1', 'Bala K', '9876543210'), KUMAR], {
      taken: [typed('t', 'Mani M', '9000000001')],
    })
    expect(result.people.map((p) => p.displayName)).toEqual(['Bala', 'Kumar'])
    expect(result.skipped).toHaveLength(1)
    expect(skippedText(result.skipped[0])).toBe('Picked twice')
    const again = review([MANI], { taken: [typed('t', 'Mani M', '9000000001')] })
    expect(again.people).toHaveLength(0)
    expect(skippedText(again.skipped[0])).toBe('Same phone number as Mani M')
  })

  it('never adds you a second time', () => {
    const { skipped } = review([typed('m1', 'Me', '', 'me@x.com')], {
      taken: [{ displayName: 'Siva', email: 'me@x.com', isSelf: true }],
    })
    expect(skippedText(skipped[0])).toBe('Same email as you')
  })

  it('asks when only the name matches, and is settled by a new name', () => {
    const first = review([KUMAR, typed('m2', 'kumar ')])
    expect(first.unresolved).toBe(1)
    expect(first.people[1].issue).toMatchObject({ kind: 'name', other: { profileId: 'p2' } })
    const renamed = review([KUMAR, typed('m2', 'Kumar S')])
    expect(renamed.unresolved).toBe(0)
    expect(review([typed('m3', ' ')]).people[0].issue).toEqual({ kind: 'blank' })
  })

  it('asks before saving someone new under a saved name, not when they are only added to the event', () => {
    const person = typed('m1', 'Kumar', '9111111111')
    expect(review([person]).unresolved).toBe(0)
    expect(review([{ ...person, save: true }]).people[0].issue).toMatchObject({ kind: 'saved' })
    expect(review([{ ...person, save: true, isNew: true }]).unresolved).toBe(0)
    expect(review([{ ...person, save: true, profileId: 'p2' }]).unresolved).toBe(0)
  })

  it('links someone with a saved member’s number to them', () => {
    expect(review([typed('m1', 'Bala K', '98765 43210')]).people[0]).toMatchObject({
      profileId: 'p1',
      displayName: 'Bala K',
    })
  })
})

describe('reviewPeople for a group', () => {
  const review = (incoming, taken = []) => reviewPeople(incoming, { target: 'group', saved: SAVED, taken })

  it('lets two people share a name, but asks whether a new one is already saved', () => {
    expect(review([KUMAR, { ...saved('p9', 'Kumar') }]).unresolved).toBe(0)
    expect(review([typed('m1', 'KUMAR')]).people[0].issue).toMatchObject({ kind: 'saved', others: [KUMAR] })
  })

  it('leaves out who is in the group already', () => {
    expect(review([typed('m1', 'B', '9876543210')], [BALA]).people).toHaveLength(0)
  })

  it('refuses an email and a number of two different saved members', () => {
    const { people } = review([typed('m1', 'Mixed', '9000000001', 'bala@example.com')])
    expect(people[0].issue).toMatchObject({ kind: 'clash', others: [BALA, MANI] })
  })
})

describe('copying people from an event', () => {
  const roster = [
    {
      id: 'm1',
      user_id: 'me',
      display_name: 'Siva',
      role: 'organizer',
      status: 'active',
    },
    {
      id: 'm2',
      user_id: 'u2',
      display_name: 'Bob',
      role: 'admin',
      status: 'active',
      phone: '9000000002',
      email: null,
      notes: 'Paid the hotel',
      joined_at: '2026-01-01',
      invitation_id: 'i1',
      member_profile_id: 'p7',
      expected_amount: 5000,
    },
    { id: 'm3', display_name: 'Ravi', role: 'participant', status: 'invited', phone: null, email: 'r@x.com' },
    { id: 'm4', display_name: 'Gone', role: 'participant', status: 'left' },
    { id: 'm5', display_name: 'Removed', role: 'participant', status: 'removed' },
  ]

  it('takes current people except you, and only their name and contact details', () => {
    const people = peopleFromRoster(roster, { eventName: 'Kodai', exceptUserId: 'me' })
    expect(people).toEqual([
      { id: 'm2', profileId: 'p7', displayName: 'Bob', phone: '9000000002', email: '', source: 'Kodai' },
      { id: 'm3', profileId: null, displayName: 'Ravi', phone: '', email: 'r@x.com', source: 'Kodai' },
    ])
    // What reaches the server: an admin comes over as a plain participant, with no notes or money.
    expect(people.map(toParticipantPayload)).toEqual([
      { display_name: 'Bob', phone: '9000000002', email: null, role: 'participant', member_profile_id: 'p7' },
      { display_name: 'Ravi', phone: null, email: 'r@x.com', role: 'participant' },
    ])
  })
})

describe('payloads', () => {
  it('sends notes and the photo to a group, never to an event', () => {
    const person = { ...BALA, notes: ' Vegan ', avatarPath: 'u/b.png', save: true }
    expect(toGroupMemberPayload(person)).toEqual({
      full_name: 'Bala',
      phone: '+91 98765 43210',
      email: 'bala@example.com',
      notes: 'Vegan',
      avatar_path: 'u/b.png',
      member_profile_id: 'p1',
    })
    expect(toParticipantPayload(person)).toEqual({
      display_name: 'Bala',
      phone: '+91 98765 43210',
      email: 'bala@example.com',
      role: 'participant',
      member_profile_id: 'p1',
      save: true,
    })
  })

  it('reads a list of names, one per line', () => {
    const { people, lines, problems } = parsePeopleLines('Priya\n\nArun, 98765 43210\nBad, abc')
    expect(people.map((p) => [p.displayName, p.phone])).toEqual([
      ['Priya', ''],
      ['Arun', '98765 43210'],
      ['Bad', 'abc'],
    ])
    expect(lines).toEqual([1, 3, 4])
    expect(problems).toEqual([expect.stringMatching(/^Line 4: /)])
    expect(parsePeopleLines(Array.from({ length: 201 }, (_, i) => `P${i}`).join('\n')).problems[0]).toMatch(
      /at most 200/,
    )
  })
})
