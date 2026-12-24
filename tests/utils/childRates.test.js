import { describe, expect, it } from 'vitest'
import { expectedPreview } from '@/features/collection/collectionRules'
import { childShareOptions, keepToken, peopleInOptions } from '@/features/expense-management/childShareRules'
import { expenseToForm, newExpenseForm, sharedByText, splitLabel } from '@/features/expense-management/expenseRules'
import {
  includableExpenses,
  includePreview,
  leftOutPeople,
  valuesWithPeople,
} from '@/features/expense-management/leftOutRules'
import { sharesFor, valuesWithWeights } from '@/features/expense-management/shareWeights'
import { peopleFromRoster, toParticipantPayload } from '@/features/groups/peopleRules'
import { childLabel, memberRate, memberWeight, paiseAtRate, rateError, rateText } from '@/utils/childRates'
import { previewSplit } from '@/validations/expense.schemas'

const adult = (id, extra = {}) => ({
  id,
  display_name: id.toUpperCase(),
  status: 'active',
  created_at: '2026-12-20T09:00:00Z',
  is_child: false,
  child_rate: null,
  share_rate: 100,
  ...extra,
})
const child = (id, rate = 50, extra = {}) => adult(id, { is_child: true, share_rate: rate, ...extra })
const ME = { id: 'a', role: 'organizer', event: { status: 'active' } }

/** weights: { member id: weight }, or a list of ids for an equal split. */
function expense(id, amount, weights, extra = {}) {
  const equal = Array.isArray(weights)
  const ids = equal ? weights : Object.keys(weights)
  return {
    id,
    title: id,
    amount,
    status: 'approved',
    version: 1,
    category_id: 'cat',
    expense_date: '2026-12-21',
    created_at: '2026-12-21T09:00:00Z',
    submitted_by: 'a',
    payments: [{ member_id: 'a', amount, source: 'member' }],
    splits: ids.map((m) => ({
      member_id: m,
      share_amount: 0,
      split_type: equal ? 'equal' : 'weighted',
      weight: equal ? null : weights[m],
    })),
    ...extra,
  }
}
const sum = (map) => [...map.values()].reduce((total, paise) => total + paise, 0)
const splitsOf = (values) => Object.fromEntries(values.splits.map((s) => [s.memberId, s.weight]))

describe('rates', () => {
  it('are a full part for adults, the resolved percentage for children', () => {
    expect([adult('a'), child('k'), child('t', 0), { is_child: true }, undefined].map(memberRate)).toEqual([
      100, 50, 0, 50, 100,
    ])
    expect(memberWeight(child('k', 33))).toBe(0.33)
    expect([0, 25, 50, 100].map(rateText)).toEqual(['free', '25%', 'half', '100%'])
    expect(childLabel(child('t', 0))).toBe('Child · free')
  })

  it('every whole percentage is a weight with at most two decimals', () => {
    for (let rate = 0; rate <= 100; rate++) expect(String(memberWeight(child('k', rate)))).toMatch(/^\d(\.\d{1,2})?$/)
  })

  it('round amounts like the database', () => {
    expect(paiseAtRate(400000, 50)).toBe(200000)
    expect(paiseAtRate(399900, 25)).toBe(99975)
    expect(paiseAtRate(101, 50)).toBe(51)
  })

  it.each([
    ['0', true],
    ['100', true],
    [33, true],
    ['', false],
    ['101', false],
    ['12.5', false],
    ['-5', false],
    ['half', false],
  ])('%s is valid: %s', (value, ok) => expect(rateError(value) === null).toBe(ok))
})

describe('the collection', () => {
  it('expects less from children', () => {
    expect(expectedPreview('4000', 20)).toBe(8_000_000)
    expect(expectedPreview('4000', 20, [50, 50])).toBe(7_600_000)
    expect(expectedPreview('4000', 3, [0, 25])).toBe(500_000)
    expect(expectedPreview('abc', 3, [50])).toBeNull()
  })
})

describe('adding people', () => {
  it('sends who is a child, and copies it from another event without the rate', () => {
    expect(toParticipantPayload({ displayName: 'Kavi', isChild: true })).toMatchObject({ is_child: true })
    expect(toParticipantPayload({ displayName: 'Asha' })).not.toHaveProperty('is_child')
    const [kid, grown] = peopleFromRoster([child('k', 25, { child_rate: 25 }), adult('z')], { eventName: 'Ooty' })
    expect(kid).toMatchObject({ displayName: 'K', isChild: true })
    expect(kid).not.toHaveProperty('childRate')
    expect(grown).not.toHaveProperty('isChild')
  })
})

describe('a new expense', () => {
  const form = (roster) => ({ ...newExpenseForm(ME, roster), amount: '38000' })

  it('is split equally while there are only adults', () => {
    expect(form([adult('a'), adult('b')])).toMatchObject({ splitType: 'equal' })
  })

  it('uses the rates: 18 adults and 2 children at half share 38,000', () => {
    const roster = [...Array.from({ length: 18 }, (_, i) => adult(i ? `a${i}` : 'a')), child('k1'), child('k2')]
    const values = form(roster)
    expect(values.splitType).toBe('weighted')
    const { shares } = previewSplit(values)
    expect(shares.a).toBe(200000)
    expect(shares.k1).toBe(100000)
    expect(Object.values(shares).reduce((a, b) => a + b, 0)).toBe(3_800_000)
    expect(sharedByText(values, roster)).toBe('Everyone shares it, children at their rate (20 people)')
  })

  it('leaves free children out', () => {
    const roster = [adult('a'), adult('b'), child('t', 0)]
    const values = form(roster)
    expect(values.splitType).toBe('equal')
    expect(values.shareRows.map((r) => [r.memberId, r.selected, r.weight])).toEqual([
      ['a', true, '1'],
      ['b', true, '1'],
      ['t', false, '1'],
    ])
    expect(sharedByText(values, roster)).toBe('Everyone shares it equally (2 people, 1 child free)')
  })

  it('still has somebody to share it when everybody is free', () => {
    const values = form([child('x', 0), child('y', 0)])
    expect(values.splitType).toBe('equal')
    expect(values.shareRows.every((r) => r.selected)).toBe(true)
  })
})

describe('words for a split', () => {
  const roster = [adult('a'), adult('b'), child('k')]
  it('names one that follows the rates, and only that', () => {
    expect(splitLabel(expense('x', 10, { a: 1, b: 1, k: 0.5 }), roster)).toBe('Equally, children at their rate')
    expect(splitLabel(expense('x', 10, { a: 2, b: 1, k: 0.5 }), roster)).toBe('By weight')
    expect(splitLabel(expense('x', 10, { a: 1, b: 1, k: 0.25 }), roster)).toBe('By weight')
    expect(splitLabel(expense('x', 10, ['a', 'b', 'k']), roster)).toBe('Split equally')
  })

  it('switching a saved equal expense to weights starts at the rates', () => {
    const { splitType, shareRows } = expenseToForm(expense('x', 10, ['a', 'b', 'k']), roster)
    expect(splitType).toBe('equal')
    expect(shareRows.map((r) => r.weight)).toEqual(['1', '1', '0.5'])
  })
})

describe('people missing from expenses', () => {
  const late = { created_at: '2026-12-23T09:00:00Z' }

  it('never include free children', () => {
    const roster = [adult('a'), adult('b'), child('t', 0, late), child('k', 50, late)]
    expect(leftOutPeople(roster, [expense('bus', 300, ['a', 'b'])]).map((m) => m.id)).toEqual(['k'])
  })

  it('are added at their rate, also to an expense that already has children', () => {
    const roster = [adult('a'), adult('b'), child('k', 50), child('n', 25, late), adult('z', late)]
    const bus = expense('bus', 1000, { a: 1, b: 1, k: 0.5 })
    expect(includableExpenses(ME, roster, [bus], [roster[3]]).options).toEqual([{ expense: bus, everyone: true }])
    const preview = includePreview(bus, ['n', 'z'], roster)
    expect(preview).toMatchObject({ added: ['n', 'z'], mixed: true, before: { count: 3, paise: 40000, exact: true } })
    expect(preview.after).toEqual({ count: 5, paise: 26666, exact: false })
    expect(preview.gains.get('n')).toBe(6667)
    const values = valuesWithPeople(bus, roster, ['n', 'z'])
    expect(values.splitType).toBe('weighted')
    expect(splitsOf(values)).toEqual({ a: '1', b: '1', k: '0.5', n: '0.25', z: '1' })
  })

  it('an equal expense stays equal when only adults join', () => {
    const roster = [adult('a'), adult('z', late)]
    expect(valuesWithPeople(expense('bus', 10, ['a']), roster, ['z']).splitType).toBe('equal')
  })
})

describe('childShareOptions', () => {
  const roster = [adult('a'), adult('b'), adult('c'), child('k')]
  const equal = expense('stay', 7000, ['a', 'b', 'c', 'k'])

  it('finds expenses where a child pays another part than their rate', () => {
    const { options, others } = childShareOptions(ME, roster, [equal])
    expect(others).toBe(0)
    expect(options).toHaveLength(1)
    expect(options[0].people).toEqual([{ member: roster[3], before: 175000, after: 100000 }])
    expect(options[0].adult).toEqual({
      before: { paise: 175000, exact: true },
      after: { paise: 200000, exact: true },
    })
    expect(sum(sharesFor(equal, options[0].weights))).toBe(700000)
    const values = valuesWithWeights(equal, roster, options[0].weights)
    expect(values).toMatchObject({ splitType: 'weighted', amount: '7000.00', title: 'stay' })
    expect(splitsOf(values)).toEqual({ a: '1', b: '1', c: '1', k: '0.5' })
    expect(peopleInOptions(options).map(keepToken)).toEqual(['k:50'])
  })

  it('is quiet once the expense follows the rates, or when nobody is a child', () => {
    expect(childShareOptions(ME, roster, [expense('x', 7000, { a: 1, b: 1, c: 1, k: 0.5 })]).options).toEqual([])
    expect(childShareOptions(ME, roster.slice(0, 3), [equal]).options).toEqual([])
    expect(childShareOptions(ME, undefined, undefined).options).toEqual([])
  })

  it('leaves alone weights chosen by hand, custom amounts, and what may not be edited', () => {
    const hand = expense('hand', 70, { a: 2, b: 1, k: 1 })
    const custom = expense('gift', 70, ['a', 'k'])
    custom.splits.forEach((s) => (s.split_type = 'custom'))
    const old = expense('old', 70, ['a', 'k'], { status: 'voided' })
    expect(childShareOptions(ME, roster, [hand, custom, old])).toEqual({ options: [], others: 1 })
    expect(childShareOptions({ ...ME, id: 'b', role: 'participant' }, roster, [equal]).options).toEqual([])
  })

  it('takes a free child out, but never the last person', () => {
    const withFree = [adult('a'), child('t', 0)]
    const { options } = childShareOptions(ME, withFree, [expense('x', 100, ['a', 't']), expense('y', 100, ['t'])])
    expect(options.map((o) => o.expense.id)).toEqual(['x'])
    expect(options[0].people[0]).toMatchObject({ before: 5000, after: 0 })
    expect(valuesWithWeights(options[0].expense, withFree, options[0].weights)).toMatchObject({ splitType: 'equal' })
  })

  it('does not list expenses shared only by children at the same rate', () => {
    expect(childShareOptions(ME, [child('k'), child('l')], [expense('ice', 90, ['k', 'l'])]).options).toEqual([])
  })

  describe('right after a change', () => {
    it('offers a former child the full part again, also where weights were chosen by hand', () => {
      const now = [adult('a'), adult('b'), adult('k')]
      const list = [expense('usual', 250, { a: 1, b: 1, k: 0.5 }), expense('hand', 350, { a: 2, b: 1, k: 0.5 })]
      expect(childShareOptions(ME, now, list).options).toEqual([])
      const { options } = childShareOptions(ME, now, list, [{ id: 'k', before: 50 }])
      expect(options.map((o) => [o.expense.id, o.usual])).toEqual([
        ['usual', true],
        ['hand', false],
      ])
      expect(valuesWithWeights(list[0], now, options[0].weights).splitType).toBe('equal')
    })

    it('offers to bring in someone who was free, only where everybody else shares', () => {
      const now = [adult('a'), adult('b'), child('k', 50)]
      const list = [expense('all', 250, ['a', 'b']), expense('some', 250, ['a'])]
      const { options } = childShareOptions(ME, now, list, [{ id: 'k', before: 0 }])
      expect(options.map((o) => o.expense.id)).toEqual(['all'])
      expect(options[0].people[0]).toMatchObject({ before: 0, after: 5000 })
      // Someone who wasn't free had been left out on purpose.
      expect(childShareOptions(ME, now, list, [{ id: 'k', before: 25 }]).options).toEqual([])
    })
  })

  it('shares always add up to the paisa, for any rates', () => {
    for (let n = 1; n <= 40; n++) {
      const people = [adult('a'), ...Array.from({ length: n }, (_, i) => child(`k${i}`, (i * 37) % 101))]
      const bill = expense(
        'bill',
        (n * 997 + 1) / 100,
        people.map((m) => m.id),
      )
      for (const { weights } of childShareOptions(ME, people, [bill]).options) {
        expect(sum(sharesFor(bill, weights))).toBe(n * 997 + 1)
      }
    }
  })
})
