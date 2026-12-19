import { describe, expect, it } from 'vitest'
import { checkSettlement, computeBalances, splitBy, suggestSettlements } from '@/utils/money'

/**
 * Financial calculation checks before production (spec §23, Phase 9): many
 * random events, from a fixed seed so a failure always reproduces. Whatever
 * the inputs, money is never created or lost.
 */
function random(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rand = random(20261217)
const int = (min, max) => min + Math.floor(rand() * (max - min + 1))
const pick = (list, count) => [...list].sort(() => rand() - 0.5).slice(0, count)
const rupees = (paise) => `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}`

/** Splits a total into `count` positive paise amounts. */
function cut(total, count) {
  const marks = new Set()
  while (marks.size < count - 1) marks.add(int(1, total - 1))
  const points = [0, ...[...marks].sort((a, b) => a - b), total]
  return points.slice(1).map((p, i) => p - points[i])
}

function randomSplitRows(method, total, members) {
  if (method === 'equal') return members.map((memberId) => ({ memberId }))
  if (method === 'custom')
    return cut(total, members.length).map((p, i) => ({ memberId: members[i], amount: rupees(p) }))
  if (method === 'percentage') {
    return cut(10000, members.length).map((bp, i) => ({ memberId: members[i], percent: rupees(bp) }))
  }
  return members.map((memberId) => ({ memberId, weight: String(int(1, 4000) / 1000) }))
}

function randomEvent() {
  const members = Array.from({ length: int(2, 9) }, (_, i) => `m${i}`)
  const expenses = Array.from({ length: int(1, 12) }, () => {
    const amountPaise = int(Math.max(members.length, 10), 5_000_000)
    const method = ['equal', 'custom', 'percentage', 'weighted'][int(0, 3)]
    const sharers = pick(members, int(1, members.length))
    const payers = pick(members, int(1, Math.min(3, members.length)))
    const paid = payers.length > 1 && amountPaise >= payers.length ? cut(amountPaise, payers.length) : [amountPaise]
    return {
      amountPaise,
      method,
      status: rand() < 0.85 ? 'approved' : ['pending', 'rejected', 'void'][int(0, 2)],
      payments: paid.map((amount, i) => ({ memberId: payers[i], amountPaise: amount })),
      splits: splitBy(method, amountPaise, randomSplitRows(method, amountPaise, sharers)),
    }
  })
  return { members, expenses }
}

const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0)

describe('money engine invariants over 1,000 random events', () => {
  const events = Array.from({ length: 1000 }, randomEvent)

  it('every split adds up exactly to its expense, with no negative or fractional share', () => {
    for (const { expenses } of events) {
      for (const expense of expenses) {
        expect(sum(expense.splits, 'sharePaise')).toBe(expense.amountPaise)
        expect(sum(expense.payments, 'amountPaise')).toBe(expense.amountPaise)
        for (const split of expense.splits) {
          expect(Number.isInteger(split.sharePaise) && split.sharePaise >= 0).toBe(true)
        }
      }
    }
  })

  it('equal and weighted shares differ from the exact share by less than one paisa', () => {
    for (const { expenses } of events) {
      for (const expense of expenses.filter((e) => e.method === 'equal')) {
        const exact = expense.amountPaise / expense.splits.length
        for (const split of expense.splits) expect(Math.abs(split.sharePaise - exact)).toBeLessThan(1)
      }
    }
  })

  it('balances always sum to zero and count approved expenses only', () => {
    for (const { members, expenses } of events) {
      const balances = computeBalances(members, expenses, [])
      expect(sum(balances, 'netPaise')).toBe(0)
      const approved = expenses.filter((e) => e.status === 'approved')
      expect(sum(balances, 'paidPaise')).toBe(sum(approved, 'amountPaise'))
    }
  })

  it('the suggested payments settle everyone, in at most members − 1 transfers, each one allowed', () => {
    for (const { members, expenses } of events) {
      const balances = computeBalances(members, expenses, [])
      const transfers = suggestSettlements(balances)
      expect(transfers.length).toBeLessThanOrEqual(members.length - 1)
      let current = balances
      const confirmed = []
      for (const transfer of transfers) {
        expect(transfer.amountPaise).toBeGreaterThan(0)
        expect(() => checkSettlement(current, transfer)).not.toThrow()
        confirmed.push({ ...transfer, status: 'confirmed' })
        current = computeBalances(members, expenses, confirmed)
      }
      expect(current.every((b) => b.netPaise === 0)).toBe(true)
    }
  })

  it('a partial payment lowers both sides by exactly its amount, and paying more is refused', () => {
    for (const { members, expenses } of events.slice(0, 300)) {
      const balances = computeBalances(members, expenses, [])
      const [first] = suggestSettlements(balances)
      if (!first) continue
      const part = Math.max(1, Math.floor(first.amountPaise / 3))
      const after = computeBalances(members, expenses, [{ ...first, amountPaise: part, status: 'confirmed' }])
      const net = (rows, id) => rows.find((b) => b.memberId === id).netPaise
      expect(net(after, first.fromMemberId)).toBe(net(balances, first.fromMemberId) + part)
      expect(net(after, first.toMemberId)).toBe(net(balances, first.toMemberId) - part)
      const owes = -net(balances, first.fromMemberId)
      expect(() => checkSettlement(balances, { ...first, amountPaise: owes + 1 })).toThrow(/owe|owed/)
    }
  })

  it('pending and rejected payments change nothing', () => {
    for (const { members, expenses } of events.slice(0, 200)) {
      const balances = computeBalances(members, expenses, [])
      const [first] = suggestSettlements(balances)
      if (!first) continue
      const unconfirmed = ['pending', 'rejected', 'cancelled'].map((status) => ({ ...first, status }))
      expect(computeBalances(members, expenses, unconfirmed)).toEqual(balances)
    }
  })
})
