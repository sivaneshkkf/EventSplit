import { describe, expect, it } from 'vitest'
import {
  matchesMemberSearch,
  memberActions,
  reviewContactRows,
  splitRoster,
} from '@/features/participant-management/memberRules'
import { cleanPhone, contactsToRows, inviteMessage, inviteUrl, whatsappUrl } from '@/utils/share'
import { memberSchema } from '@/validations/member.schemas'

const ORG = { id: 'o', role: 'organizer' }
const ADM = { id: 'a', role: 'admin' }
const PAR = { id: 'p', role: 'participant' }

const row = (overrides) => ({ id: 'x', user_id: 'u', role: 'participant', status: 'active', ...overrides })
const unlinked = row({ id: 'n', user_id: null, status: 'invited' })
const on = (actions) =>
  Object.keys(actions)
    .filter((key) => actions[key])
    .sort()

describe('memberActions', () => {
  it('organizer can manage a joined participant fully', () => {
    expect(on(memberActions(ORG, row({})))).toEqual(['makeAdmin', 'makeOrganizer', 'remove'])
  })

  it('organizer can demote an admin', () => {
    expect(on(memberActions(ORG, row({ role: 'admin' })))).toEqual(['makeOrganizer', 'makeParticipant', 'remove'])
  })

  it('only members with an account can become organizer; unlinked ones get invite links', () => {
    expect(on(memberActions(ORG, unlinked))).toEqual(['createInvite', 'makeAdmin', 'remove'])
    expect(on(memberActions(ORG, { ...unlinked, invitation_status: 'pending', invitation_id: 'i' }))).toEqual([
      'createInvite',
      'makeAdmin',
      'remove',
      'revokeInvite',
    ])
  })

  it('admins manage participants only and never roles', () => {
    expect(on(memberActions(ADM, row({})))).toEqual(['remove'])
    expect(on(memberActions(ADM, unlinked))).toEqual(['createInvite', 'remove'])
    expect(on(memberActions(ADM, row({ role: 'admin' })))).toEqual([])
    expect(on(memberActions(ADM, row({ role: 'organizer' })))).toEqual([])
  })

  it('participants can only leave', () => {
    expect(on(memberActions(PAR, row({})))).toEqual([])
    expect(on(memberActions(PAR, unlinked))).toEqual([])
    expect(on(memberActions(PAR, row({ id: 'p' })))).toEqual(['leave'])
  })

  it('the organizer cannot leave or act on themself; former members have no actions', () => {
    expect(on(memberActions(ORG, row({ id: 'o', role: 'organizer' })))).toEqual([])
    expect(on(memberActions(ORG, row({ status: 'left' })))).toEqual([])
    expect(on(memberActions(ORG, row({ status: 'removed' })))).toEqual([])
  })
})

describe('roster helpers', () => {
  it('splits current and former members and searches', () => {
    const roster = [
      row({ id: '1', display_name: 'Asha' }),
      row({ id: '2', status: 'left', display_name: 'Ravi' }),
      unlinked,
    ]
    const { current, former } = splitRoster(roster)
    expect(current.map((m) => m.id)).toEqual(['1', 'n'])
    expect(former.map((m) => m.id)).toEqual(['2'])
    expect(matchesMemberSearch({ display_name: 'Asha', phone: '+91 98765' }, '9876')).toBe(true)
    expect(matchesMemberSearch({ display_name: 'Asha' }, 'ravi')).toBe(false)
  })
})

describe('contact picker rows', () => {
  it('cleans phone numbers to what the database accepts', () => {
    expect(cleanPhone('+91 98765-43210')).toBe('+919876543210')
    expect(cleanPhone('(044) 2345 6789')).toBe('04423456789')
    expect(cleanPhone('')).toBe('')
    expect(cleanPhone(undefined)).toBe('')
  })

  it('maps picked contacts to editable rows and drops empty ones', () => {
    const rows = contactsToRows([
      { name: ['', 'Priya'], tel: ['+91 98765 43210', '0'], email: [] },
      { name: [], tel: [], email: [] },
      { name: ['Ravi'], email: ['ravi@example.com'] },
    ])
    expect(rows).toEqual([
      { displayName: 'Priya', phone: '+919876543210', email: '', role: 'participant' },
      { displayName: 'Ravi', phone: '', email: 'ravi@example.com', role: 'participant' },
    ])
  })

  it('flags invalid fields and duplicates against the event and within the list', () => {
    const roster = [
      { display_name: 'Asha', email: 'asha@example.com', phone: '+91 90000 00001', status: 'active' },
      { display_name: 'Gone', status: 'removed' },
    ]
    const errors = reviewContactRows(
      [
        { displayName: 'asha ', phone: '', email: '', role: 'participant' },
        { displayName: 'New', phone: '+919000000001', email: '', role: 'participant' },
        { displayName: 'Gone', phone: '', email: 'bad', role: 'participant' },
        { displayName: 'Twin', phone: '', email: '', role: 'participant' },
        { displayName: 'twin', phone: '', email: '', role: 'participant' },
        { displayName: '', phone: '', email: '', role: 'participant' },
      ],
      roster,
    )
    expect(errors[0].displayName).toMatch(/already in the event/)
    expect(errors[1].phone).toMatch(/already in the event/)
    expect(errors[2]).toEqual({ email: 'Enter a valid email address.' })
    expect(errors[3]).toBeUndefined()
    expect(errors[4].displayName).toMatch(/already in the event/)
    expect(errors[5].displayName).toBe('Enter their name.')
  })
})

describe('invite links', () => {
  it('builds the link and messages', () => {
    const url = inviteUrl('a'.repeat(43), 'https://eventsplit.app')
    expect(url).toBe(`https://eventsplit.app/invite/${'a'.repeat(43)}`)
    expect(inviteMessage('Ooty', url)).toContain(url)
    expect(whatsappUrl('Hi & bye')).toBe('https://wa.me/?text=Hi%20%26%20bye')
  })
})

describe('memberSchema', () => {
  it('accepts a name alone and validates phone and email', () => {
    expect(memberSchema.safeParse({ displayName: ' Priya ', phone: '', email: '', role: 'participant' }).success).toBe(
      true,
    )
    expect(memberSchema.safeParse({ displayName: 'P', phone: 'call me', email: '', role: 'participant' }).success).toBe(
      false,
    )
    expect(memberSchema.safeParse({ displayName: 'P', phone: '', email: 'x@', role: 'participant' }).success).toBe(
      false,
    )
    expect(memberSchema.safeParse({ displayName: 'P', phone: '', email: '', role: 'organizer' }).success).toBe(false)
  })
})
