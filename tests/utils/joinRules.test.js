import { describe, expect, it } from 'vitest'
import {
  approvableTogether,
  canApprove,
  contestedNames,
  joinView,
  suggestedPerson,
} from '@/features/invitations/joinRules'

const page = (extra = {}) => ({ status: 'open', already_member: false, request: null, people: [], ...extra })

describe('joinView', () => {
  it.each([
    [null, 'unknown'],
    [page(), 'choose'],
    [page({ already_member: true, status: 'off' }), 'member'],
    [page({ request: { status: 'pending' } }), 'waiting'],
    [page({ status: 'off', request: { status: 'pending' } }), 'waiting'],
    [page({ status: 'closed', request: { status: 'pending' } }), 'closed'],
    [page({ request: { status: 'rejected' } }), 'choose'],
    [page({ request: { status: 'cancelled' } }), 'choose'],
    [page({ status: 'off', request: { status: 'rejected' } }), 'off'],
  ])('%j shows %s', (data, view) => {
    expect(joinView(data)).toBe(view)
  })
})

describe('suggestedPerson', () => {
  const people = [
    { id: 'a', name: 'Arun Prakash' },
    { id: 'b', name: 'Priya' },
    { id: 'c', name: 'Arun K' },
    { id: 'd', name: 'Mani' },
    { id: 'e', name: 'mani' },
  ]
  it.each([
    ['  arun   prakash ', 'a'],
    ['Priya Venkatesan', 'b'],
    ['Arun', null], // two people start with Arun
    ['Mani', null], // two people have this name
    ['Zoe', null],
    ['', null],
    [undefined, null],
  ])('for the account name %j: %s', (name, id) => {
    expect(suggestedPerson(people, name)).toBe(id)
  })
})

describe('what a manager can approve', () => {
  const requests = [
    { id: 'r1', member_id: 'm1', member_role: 'participant' },
    { id: 'r2', member_id: 'm2', member_role: 'participant' },
    { id: 'r3', member_id: 'm1', member_role: 'participant' },
    { id: 'r4', member_id: 'm4', member_role: 'admin' },
  ]
  it('leaves names two people chose, and future admins for the organizer', () => {
    expect([...contestedNames(requests)]).toEqual(['m1'])
    expect(approvableTogether(requests, 'organizer').map((r) => r.id)).toEqual(['r2', 'r4'])
    expect(approvableTogether(requests, 'admin').map((r) => r.id)).toEqual(['r2'])
    expect(canApprove(requests[3], 'admin')).toBe(false)
    expect(approvableTogether(undefined, 'organizer')).toEqual([])
  })
})
