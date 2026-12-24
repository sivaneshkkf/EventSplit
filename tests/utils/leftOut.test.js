import { describe, expect, it } from 'vitest'
import {
  includableExpenses,
  includePreview,
  leftOutPeople,
  valuesWithPeople,
} from '@/features/expense-management/leftOutRules'

const DAY1 = '2026-12-21T19:00:00Z'
const DAY2 = '2026-12-22T09:00:00Z'
const DAY3 = '2026-12-23T09:00:00Z'
const member = (id, status = 'invited', created_at = DAY1) => ({
  id,
  display_name: id.toUpperCase(),
  status,
  role: 'participant',
  created_at,
})
const ROSTER = [
  member('a', 'active'),
  member('b'),
  member('c'),
  member('new', 'invited', DAY3),
  member('gone', 'removed'),
]
const expense = (id, amount, ids, extra = {}) => ({
  id,
  title: id,
  amount,
  status: 'approved',
  version: 1,
  category_id: 'cat',
  expense_date: '2026-12-21',
  created_at: DAY2,
  submitted_by: 'a',
  payments: [{ member_id: null, amount, source: 'fund' }],
  splits: ids.map((m) => ({ member_id: m, share_amount: amount / ids.length, split_type: 'equal' })),
  ...extra,
})
const ME = { id: 'a', role: 'organizer', event: { status: 'active' } }
const ids = (list) => list.map((x) => x.id)

describe('leftOutPeople', () => {
  it('finds current people who share no pending or approved expense', () => {
    expect(ids(leftOutPeople(ROSTER, [expense('bus', 300, ['a', 'b', 'c'])]))).toEqual(['new'])
    expect(ids(leftOutPeople(ROSTER, [expense('bus', 300, ['a', 'b', 'c', 'new'])]))).toEqual([])
    expect(ids(leftOutPeople(ROSTER, [expense('bus', 300, ['a', 'b', 'c', 'new'], { status: 'voided' })]))).toEqual([])
    expect(
      ids(leftOutPeople(ROSTER, [expense('x', 300, ['a', 'b', 'c']), expense('y', 9, ['new'], { status: 'voided' })])),
    ).toEqual(['new'])
  })

  it('still reports someone missing from the older expenses once a later one includes them', () => {
    const list = [
      expense('bus', 300, ['a', 'b', 'c']),
      expense('lunch', 400, ['a', 'b', 'c', 'new'], { created_at: '2026-12-24T09:00:00Z' }),
    ]
    expect(leftOutPeople(ROSTER, list)).toEqual([expect.objectContaining({ id: 'new', noShare: false })])
  })

  it('does not report people left out on purpose', () => {
    const list = [
      expense('all', 400, ['a', 'b', 'c', 'new']),
      // B was already in the event when this was saved; so not everybody shares it.
      expense('taxi', 100, ['a', 'c']),
      // Saved after the new person came, without them.
      expense('snacks', 90, ['a', 'b', 'c'], { created_at: '2026-12-24T09:00:00Z' }),
    ]
    expect(leftOutPeople(ROSTER, list)).toEqual([])
  })

  it('has nobody to report before there are expenses, or before they are loaded', () => {
    expect(leftOutPeople(ROSTER, [])).toEqual([])
    expect(leftOutPeople(undefined, undefined)).toEqual([])
  })
})

describe('includableExpenses', () => {
  it('offers the equal splits, and marks those everybody else shares', () => {
    const custom = expense('gift', 100, ['a', 'b'])
    custom.splits.forEach((s) => (s.split_type = 'custom'))
    const list = [
      expense('bus', 300, ['a', 'b', 'c', 'gone']),
      expense('taxi', 100, ['a', 'b']),
      custom,
      expense('old', 50, ['a'], { status: 'rejected' }),
    ]
    const { options, others } = includableExpenses(ME, ROSTER, list, [ROSTER[3]])
    expect(options.map((o) => [o.expense.id, o.everyone])).toEqual([
      ['bus', true],
      ['taxi', false],
    ])
    expect(others).toBe(1)
  })

  it('offers nothing where the expense cannot be edited', () => {
    const me = { ...ME, id: 'b', role: 'participant' }
    expect(includableExpenses(me, ROSTER, [expense('bus', 300, ['a'])], [ROSTER[3]]).options).toEqual([])
  })
})

describe('includePreview', () => {
  it('works out the share before and after, in paise', () => {
    const sixteen = Array.from({ length: 16 }, (_, i) => `p${i}`)
    const preview = includePreview(expense('stay', 2000, sixteen), ['n1', 'n2', 'n3', 'n4'])
    expect(preview.before).toEqual({ count: 16, paise: 12500, exact: true })
    expect(preview.after).toEqual({ count: 20, paise: 10000, exact: true })
  })

  it('says when the shares differ by a paisa, and skips people already in it', () => {
    const preview = includePreview(expense('tea', 100, ['a', 'b']), ['b', 'new'])
    expect(preview.added).toEqual(['new'])
    expect(preview.after).toEqual({ count: 3, paise: 3333, exact: false })
  })
})

describe('valuesWithPeople', () => {
  it('adds the people and keeps everything else, including the fund as payer and someone who left', () => {
    const values = valuesWithPeople(expense('bus', 300, ['a', 'b', 'gone'], { notes: 'AC' }), ROSTER, ['new'])
    expect(values).toMatchObject({ title: 'bus', amount: '300.00', splitType: 'equal', notes: 'AC', categoryId: 'cat' })
    expect(values.payments).toEqual([{ memberId: 'fund', amount: '300.00' }])
    expect(values.splits.map((s) => s.memberId).sort()).toEqual(['a', 'b', 'gone', 'new'])
  })
})
