// Splitting tests (spec §7, §23), adapted from the money-engine skill's reference tests.
import { describe, expect, it } from 'vitest'
import {
  allocate,
  checkSettlement,
  computeBalances,
  splitBy,
  splitCustom,
  splitEqual,
  splitPercentage,
  splitWeighted,
  suggestSettlements,
  validateExpense,
} from '@/utils/money'

const codeOf = (fn) => {
  try {
    fn()
  } catch (error) {
    return error.code
  }
  return null
}
const sumShares = (rows) => rows.reduce((sum, row) => sum + row.sharePaise, 0)
const byMember = (rows) => Object.fromEntries(rows.map((row) => [row.memberId, row.sharePaise]))

describe('equal split', () => {
  it('gives the leftover paisa to the smallest member id', () => {
    expect(byMember(splitEqual(100000, ['c', 'a', 'b']))).toEqual({ a: 33334, b: 33333, c: 33333 })
  })

  it('does not depend on input order', () => {
    expect(byMember(splitEqual(100000, ['a', 'b', 'c']))).toEqual(byMember(splitEqual(100000, ['c', 'b', 'a'])))
  })

  it('charges only the selected participants', () => {
    const rows = splitEqual(600000, ['siva', 'arun', 'ajith', 'anish'])
    expect(rows.map((row) => row.sharePaise)).toEqual([150000, 150000, 150000, 150000])
    expect(rows.some((row) => row.memberId === 'bala' || row.memberId === 'kumar')).toBe(false)
  })

  it('always sums to the expense amount', () => {
    for (const amount of [1, 2, 99, 100001, 999999]) {
      for (let n = 1; n <= 7; n += 1) {
        const ids = Array.from({ length: n }, (_, i) => `m${i}`)
        expect(sumShares(splitEqual(amount, ids))).toBe(amount)
      }
    }
  })
})

describe('custom split', () => {
  it('accepts shares that add up', () => {
    expect(
      byMember(
        splitCustom(600000, [
          { memberId: 'siva', amount: '2000' },
          { memberId: 'arun', amount: '1500' },
          { memberId: 'ajith', amount: '2500' },
        ]),
      ),
    ).toEqual({ siva: 200000, arun: 150000, ajith: 250000 })
  })

  it('rejects shares that do not add up', () => {
    expect(
      codeOf(() =>
        splitCustom(600000, [
          { memberId: 'siva', amount: '2000' },
          { memberId: 'arun', amount: '1500' },
        ]),
      ),
    ).toBe('SPLIT_TOTAL_MISMATCH')
  })
})

describe('percentage split', () => {
  it('hands leftover paise to the largest remainder', () => {
    expect(
      byMember(
        splitPercentage(100001, [
          { memberId: 'siva', percent: '50' },
          { memberId: 'arun', percent: '30' },
          { memberId: 'ajith', percent: '20' },
        ]),
      ),
    ).toEqual({ siva: 50001, arun: 30000, ajith: 20000 })
  })

  it('requires exactly 100%', () => {
    expect(
      codeOf(() =>
        splitPercentage(100000, [
          { memberId: 'a', percent: '50' },
          { memberId: 'b', percent: '49.99' },
        ]),
      ),
    ).toBe('PERCENT_TOTAL_MISMATCH')
  })
})

describe('weighted split', () => {
  it('splits by weight (adult 1, child 0.5)', () => {
    expect(
      byMember(
        splitWeighted(100000, [
          { memberId: 'adult1', weight: 1 },
          { memberId: 'adult2', weight: 1 },
          { memberId: 'child', weight: 0.5 },
        ]),
      ),
    ).toEqual({ adult1: 40000, adult2: 40000, child: 20000 })
  })

  it('rejects zero weights', () => {
    expect(codeOf(() => splitWeighted(100000, [{ memberId: 'a', weight: 0 }]))).toBe('INVALID_UNITS')
  })
})

describe('expense validation', () => {
  const members = new Set(['siva', 'arun', 'ajith', 'anish', 'bala', 'kumar'])
  const splits = splitEqual(600000, ['siva', 'arun', 'ajith', 'anish'])
  const validate = (payments) =>
    codeOf(() => validateExpense({ amountPaise: 600000, payments, splits, eventMemberIds: members }))

  it('accepts a single payer', () => {
    expect(validate([{ memberId: 'siva', amountPaise: 600000 }])).toBe(null)
  })

  it('accepts multiple payers that cover the amount', () => {
    expect(
      validate([
        { memberId: 'siva', amountPaise: 400000 },
        { memberId: 'arun', amountPaise: 200000 },
      ]),
    ).toBe(null)
  })

  it('rejects payments that do not cover the amount', () => {
    expect(
      validate([
        { memberId: 'siva', amountPaise: 400000 },
        { memberId: 'arun', amountPaise: 150000 },
      ]),
    ).toBe('PAYMENT_TOTAL_MISMATCH')
  })

  it('rejects people outside the event', () => {
    expect(validate([{ memberId: 'stranger', amountPaise: 600000 }])).toBe('NOT_EVENT_MEMBER')
  })

  it('rejects the same payer twice', () => {
    expect(
      validate([
        { memberId: 'siva', amountPaise: 300000 },
        { memberId: 'siva', amountPaise: 300000 },
      ]),
    ).toBe('DUPLICATE_MEMBER')
  })
})

describe('splitBy', () => {
  const rows = [
    { memberId: 'b', amount: '400', percent: '40', weight: '2' },
    { memberId: 'a', amount: '600', percent: '60', weight: '3' },
  ]
  it('routes each method to its split', () => {
    expect(byMember(splitBy('equal', 100000, rows))).toEqual({ a: 50000, b: 50000 })
    expect(byMember(splitBy('custom', 100000, rows))).toEqual({ a: 60000, b: 40000 })
    expect(byMember(splitBy('percentage', 100000, rows))).toEqual({ a: 60000, b: 40000 })
    expect(byMember(splitBy('weighted', 100000, rows))).toEqual({ a: 60000, b: 40000 })
    expect(codeOf(() => splitBy('magic', 100000, rows))).toBe('INVALID_METHOD')
  })

  it('matches the server rule on remainders (₹100 by weights 1..5)', () => {
    const parts = ['m1', 'm2', 'm3', 'm4', 'm5'].map((memberId, i) => ({ memberId, units: i + 1 }))
    const shares = allocate(10000, parts)
    expect(sumShares(shares)).toBe(10000)
    expect(shares.map((s) => s.sharePaise)).toEqual([667, 1333, 2000, 2667, 3333])
  })

  it('rejects bad input instead of rounding it', () => {
    expect(codeOf(() => splitCustom(1000, [{ memberId: 'a', amount: '10.001' }]))).toBe('TOO_MANY_DECIMALS')
    expect(codeOf(() => splitPercentage(1000, [{ memberId: 'a', percent: '33.333' }]))).toBe('TOO_MANY_DECIMALS')
    expect(codeOf(() => splitEqual(0, ['a']))).toBe('NON_POSITIVE_TOTAL')
    expect(codeOf(() => splitEqual(1000, []))).toBe('NO_PARTICIPANTS')
    expect(codeOf(() => splitEqual(1000, ['a', 'a']))).toBe('DUPLICATE_MEMBER')
  })
})

describe('balances (spec §8 table)', () => {
  const ids = ['siva', 'arun', 'ajith', 'anish', 'bala', 'kumar']
  const approved = {
    status: 'approved',
    payments: [
      { memberId: 'siva', amountPaise: 700000 },
      { memberId: 'arun', amountPaise: 500000 },
      { memberId: 'ajith', amountPaise: 400000 },
      { memberId: 'anish', amountPaise: 200000 },
    ],
    splits: splitEqual(1800000, ids),
  }
  const pending = {
    status: 'pending',
    payments: [{ memberId: 'bala', amountPaise: 100000 }],
    splits: [{ memberId: 'kumar', sharePaise: 100000 }],
  }
  const net = (balances) => Object.fromEntries(balances.map((b) => [b.memberId, b.netPaise]))

  it('uses approved expenses only', () => {
    expect(net(computeBalances(ids, [approved, pending], []))).toEqual({
      siva: 400000,
      arun: 200000,
      ajith: 100000,
      anish: -100000,
      bala: -300000,
      kumar: -300000,
    })
  })

  it('applies confirmed settlements only, including partial payments', () => {
    const balances = net(
      computeBalances(
        ids,
        [approved],
        [
          { status: 'confirmed', fromMemberId: 'bala', toMemberId: 'siva', amountPaise: 100000 },
          { status: 'pending', fromMemberId: 'kumar', toMemberId: 'siva', amountPaise: 300000 },
        ],
      ),
    )
    expect(balances.bala).toBe(-200000)
    expect(balances.siva).toBe(300000)
    expect(balances.kumar).toBe(-300000)
  })
})

describe('settlement suggestions', () => {
  const balances = [
    { memberId: 'siva', netPaise: 400000 },
    { memberId: 'arun', netPaise: 200000 },
    { memberId: 'ajith', netPaise: 100000 },
    { memberId: 'anish', netPaise: -100000 },
    { memberId: 'bala', netPaise: -300000 },
    { memberId: 'kumar', netPaise: -300000 },
  ]

  it('settles the spec §8 balances (the corrected §9.1 table)', () => {
    expect(suggestSettlements(balances)).toEqual([
      { fromMemberId: 'bala', toMemberId: 'siva', amountPaise: 300000 },
      { fromMemberId: 'kumar', toMemberId: 'arun', amountPaise: 200000 },
      { fromMemberId: 'anish', toMemberId: 'ajith', amountPaise: 100000 },
      { fromMemberId: 'kumar', toMemberId: 'siva', amountPaise: 100000 },
    ])
  })

  it('leaves everyone at zero', () => {
    const left = Object.fromEntries(balances.map((b) => [b.memberId, b.netPaise]))
    for (const transfer of suggestSettlements(balances)) {
      left[transfer.fromMemberId] += transfer.amountPaise
      left[transfer.toMemberId] -= transfer.amountPaise
    }
    expect(Object.values(left).every((value) => value === 0)).toBe(true)
  })

  it('handles a single creditor with several debtors', () => {
    expect(
      suggestSettlements([
        { memberId: 'a', netPaise: 200000 },
        { memberId: 'b', netPaise: -150000 },
        { memberId: 'c', netPaise: -50000 },
      ]),
    ).toEqual([
      { fromMemberId: 'b', toMemberId: 'a', amountPaise: 150000 },
      { fromMemberId: 'c', toMemberId: 'a', amountPaise: 50000 },
    ])
  })

  it('suggests nothing when everyone is settled', () => {
    expect(
      suggestSettlements([
        { memberId: 'a', netPaise: 0 },
        { memberId: 'b', netPaise: 0 },
      ]),
    ).toEqual([])
  })
})

describe('settlement checks', () => {
  const balances = [
    { memberId: 'siva', netPaise: 400000 },
    { memberId: 'bala', netPaise: -300000 },
    { memberId: 'arun', netPaise: -100000 },
  ]
  const check = (fromMemberId, toMemberId, amountPaise) =>
    codeOf(() => checkSettlement(balances, { fromMemberId, toMemberId, amountPaise }))

  it('allows full and partial payments', () => {
    expect(check('bala', 'siva', 300000)).toBe(null)
    expect(check('bala', 'siva', 50000)).toBe(null)
  })

  it('blocks overpayment', () => {
    expect(check('arun', 'siva', 150000)).toBe('OVERPAYMENT')
  })

  it('blocks paying yourself or someone who is owed nothing', () => {
    expect(check('siva', 'siva', 100)).toBe('SAME_MEMBER')
    expect(check('bala', 'arun', 100)).toBe('OVERPAYMENT')
  })
})
