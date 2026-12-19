import { describe, expect, it, vi } from 'vitest'
import {
  bulkItems,
  collectionPermissions,
  collectionStatus,
  collectionSummary,
  expectedPreview,
  filterCollectionRows,
  fundReport,
  isOverdue,
  memberStatements,
  percentText,
  remainingPaise,
} from '@/features/collection/collectionRules'
import { discardDraft, listDrafts, queueDraft, retryDraft, syncDrafts } from '@/features/collection/offlineQueue'
import { FUND_ID, settlementPlan } from '@/features/settlement-management/settlementRules'
import {
  adjustmentSchema,
  collectionPaymentSchema,
  collectionSettingsErrors,
  expectedAmountSchema,
  refundSchema,
} from '@/validations/collection.schemas'
import { expenseSchema, toExpenseValues } from '@/validations/expense.schemas'

const member = (memberId, name, expectedPaise, receivedPaise) => ({ memberId, name, expectedPaise, receivedPaise })

// INITIAL_COLLECTION_SPEC §19 scenario 1: six people, ₹2,000 each.
const SIX = [
  member('m1', 'Siva', 200000, 200000),
  member('m2', 'Arun', 200000, 200000),
  member('m3', 'Ajith', 200000, 100000),
  member('m4', 'Anish', 200000, 0),
  member('m5', 'Bala', 200000, 150000),
  member('m6', 'Kumar', 200000, 0),
]

describe('collection status and summary', () => {
  it('works out what is left and the status per person', () => {
    expect(remainingPaise(SIX[2])).toBe(100000)
    expect(remainingPaise(member('x', 'X', 100, 300))).toBe(0)
    expect(SIX.map(collectionStatus)).toEqual(['paid', 'paid', 'partial', 'unpaid', 'partial', 'unpaid'])
    expect(collectionStatus(member('x', 'X', 0, 0))).toBe('none')
  })

  it('adds up the overview cards and the progress (scenario 1)', () => {
    const s = collectionSummary(SIX)
    expect(s).toMatchObject({
      expectedPaise: 1200000,
      receivedPaise: 650000,
      remainingPaise: 550000,
      paidCount: 2,
      partialCount: 2,
      unpaidCount: 2,
      people: 6,
      complete: false,
    })
    expect(s.percent).toBe('54.16')
    expect(collectionSummary(SIX.map((m) => ({ ...m, receivedPaise: m.expectedPaise }))).complete).toBe(true)
  })

  it('never rounds a percentage up to 100 before it is done', () => {
    expect(percentText(8500, 12000)).toBe('70.83')
    expect(percentText(99999, 100000)).toBe('99.99')
    expect(percentText(5, 10)).toBe('50')
    expect(percentText(1, 0)).toBe('0')
  })

  it('searches, filters and sorts participants', () => {
    expect(filterCollectionRows(SIX, { query: 'AN' }).map((m) => m.name)).toEqual(['Anish'])
    expect(filterCollectionRows(SIX, { status: 'unpaid' }).map((m) => m.name)).toEqual(['Anish', 'Kumar'])
    expect(filterCollectionRows(SIX, { sort: 'pending' }).map((m) => m.name)).toEqual([
      'Anish',
      'Kumar',
      'Ajith',
      'Bala',
      'Arun',
      'Siva',
    ])
    expect(filterCollectionRows(SIX, { sort: 'status' })[0].name).toBe('Anish')
  })

  it('flags an overdue collection only while it is still open', () => {
    expect(isOverdue({ deadline: '2026-12-01', status: 'active' }, '2026-12-17')).toBe(true)
    expect(isOverdue({ deadline: '2026-12-01', status: 'closed' }, '2026-12-17')).toBe(false)
    expect(isOverdue({ deadline: null, status: 'active' }, '2026-12-17')).toBe(false)
  })

  it('previews the expected total from the amount and head count', () => {
    expect(expectedPreview('2000', 6)).toBe(1200000)
    expect(expectedPreview('20.555', 6)).toBeNull()
    expect(expectedPreview('', 6)).toBeNull()
  })
})

describe('collection permissions (spec §16)', () => {
  const me = (role, status = 'active') => ({ role, event: { status } })
  const active = { enabled: true, status: 'active' }
  it('lets the organizer do everything and an admin only record', () => {
    expect(collectionPermissions(me('organizer'), active)).toEqual({
      configure: true,
      record: true,
      adjustExpected: true,
      reverse: true,
      refund: true,
      adjust: true,
      close: true,
      viewAllHistory: true,
    })
    expect(collectionPermissions(me('admin'), active)).toMatchObject({
      configure: false,
      record: true,
      reverse: false,
      refund: false,
      viewAllHistory: true,
    })
  })

  it('gives participants read access to their own history only', () => {
    const can = collectionPermissions(me('participant'), active)
    expect(Object.values(can).every((v) => v === false)).toBe(true)
  })

  it('stops recording once closed or when the event is finished', () => {
    expect(collectionPermissions(me('organizer'), { enabled: true, status: 'closed' })).toMatchObject({
      record: false,
      refund: true,
      close: true,
    })
    expect(collectionPermissions(me('organizer', 'completed'), active).record).toBe(false)
  })
})

describe('quick entry lines (scenario 5)', () => {
  const byId = new Map(SIX.map((m) => [m.memberId, m]))
  it('skips blanks and zeros, checks each line and totals the rest', () => {
    const result = bulkItems(
      [
        { memberId: 'm3', amount: '1000' },
        { memberId: 'm4', amount: '2000' },
        { memberId: 'm5', amount: '' },
        { memberId: 'm6', amount: '0' },
      ],
      byId,
    )
    expect(result.count).toBe(2)
    expect(result.totalPaise).toBe(300000)
    expect(result.errors).toEqual({})
  })

  it('rejects a line above what is left, a paid-up person and bad numbers', () => {
    const { errors, count } = bulkItems(
      [
        { memberId: 'm3', amount: '1000.01' },
        { memberId: 'm1', amount: '1' },
        { memberId: 'm4', amount: '12.345' },
      ],
      byId,
    )
    expect(count).toBe(0)
    expect(errors).toEqual({
      m3: 'More than they still owe',
      m1: 'Already paid in full',
      m4: 'Use a number with up to 2 decimals',
    })
  })
})

describe('event fund in settlement (spec §10, scenario 8)', () => {
  const bal = (memberId, netPaise) => ({ memberId, netPaise, pendingOutPaise: 0, pendingInPaise: 0 })

  it('refunds the people owed most from the fund, then members settle the rest', () => {
    // Fund holds ₹1,000. Nets add up to the fund: 1500 + 500 - 1000 = 1000.
    const plan = settlementPlan([bal('a', 150000), bal('b', 50000), bal('c', -100000)], 100000)
    expect(plan.refunds).toEqual([{ fromMemberId: FUND_ID, toMemberId: 'a', amountPaise: 100000 }])
    expect(plan.transfers).toEqual([
      { fromMemberId: 'c', toMemberId: 'a', amountPaise: 50000 },
      { fromMemberId: 'c', toMemberId: 'b', amountPaise: 50000 },
    ])
    expect(plan.unbalancedPaise).toBe(0)
  })

  it('without a fund it is the ordinary member-to-member plan', () => {
    const plan = settlementPlan([bal('a', 100000), bal('b', -100000)])
    expect(plan.refunds).toEqual([])
    expect(plan.transfers).toEqual([{ fromMemberId: 'b', toMemberId: 'a', amountPaise: 100000 }])
  })

  it('reports a mismatch instead of suggesting wrong payments', () => {
    const plan = settlementPlan([bal('a', 100000), bal('b', -50000)], 0)
    expect(plan.transfers).toEqual([])
    expect(plan.unbalancedPaise).toBe(50000)
  })
})

describe('fund report and statements (spec §15)', () => {
  const fund = {
    balancePaise: 150000,
    collectedPaise: 1200000,
    reversedPaise: 50000,
    spentPaise: 900000,
    refundedPaise: 80000,
    carriedForwardPaise: 20000,
    adjustedInPaise: 10000,
    adjustedOutPaise: 10000,
  }
  it('goes from the opening to the closing balance', () => {
    const report = fundReport(fund)
    expect(report.rows[0]).toEqual(['Opening balance', 0])
    expect(report.rows.at(-1)).toEqual(['Closing balance', 150000])
    expect(report.difference).toBe(0)
    expect(fundReport({ ...fund, balancePaise: 150001 }).difference).toBe(1)
    expect(fundReport(null)).toBeNull()
  })

  it('builds one statement per person from collection and balances', () => {
    const statements = memberStatements({ members: [member('m1', 'Siva', 200000, 200000)] }, [
      {
        memberId: 'm1',
        name: 'Siva',
        contributedPaise: 200000,
        returnedPaise: 0,
        paidPaise: 30000,
        sharePaise: 150000,
        netPaise: 80000,
      },
      { memberId: 'm2', name: 'Arun', contributedPaise: 0, returnedPaise: 0, paidPaise: 0, sharePaise: 0, netPaise: 0 },
    ])
    expect(statements).toEqual([
      {
        memberId: 'm1',
        name: 'Siva',
        expectedPaise: 200000,
        contributedPaise: 200000,
        returnedPaise: 0,
        personalPaise: 30000,
        sharePaise: 150000,
        netPaise: 80000,
      },
    ])
  })
})

describe('collection forms', () => {
  it('checks the settings only when the collection is on', () => {
    expect(collectionSettingsErrors({ enabled: false, defaultAmount: '' })).toEqual({})
    expect(collectionSettingsErrors({ enabled: true, collectionType: 'fixed', defaultAmount: '0' })).toEqual({
      defaultAmount: 'The amount must be greater than zero.',
    })
    expect(collectionSettingsErrors({ enabled: true, collectionType: 'fixed', defaultAmount: '2000' })).toEqual({})
  })

  const payment = (extra) => ({
    memberId: 'm3',
    amount: '1000',
    method: 'cash',
    paidOn: '2026-12-01',
    reference: '',
    notes: '',
    ...extra,
  })
  it('caps a payment at what the person still owes (scenario 3)', () => {
    const schema = collectionPaymentSchema({ maxPaise: () => 100000 })
    expect(schema.safeParse(payment()).success).toBe(true)
    const over = schema.safeParse(payment({ amount: '1000.01' }))
    expect(over.error.issues[0].message).toBe('That’s more than they still owe (₹1,000.00).')
    expect(schema.safeParse(payment({ amount: '0' })).success).toBe(false)
    expect(schema.safeParse(payment({ paidOn: '2999-01-01' })).success).toBe(false)
  })

  it('caps a refund and an adjustment out at the fund', () => {
    const refund = refundSchema({ maxPaise: () => 50000 })
    expect(refund.safeParse(payment({ amount: '500', method: 'carried_forward' })).success).toBe(true)
    expect(refund.safeParse(payment({ amount: '501' })).success).toBe(false)
    const adjust = adjustmentSchema({ fundPaise: 10000 })
    const base = {
      memberId: 'm1',
      direction: 'out',
      amount: '100',
      reason: 'Cash taken for fuel',
      paidOn: '2026-12-01',
    }
    expect(adjust.safeParse(base).success).toBe(true)
    expect(adjust.safeParse({ ...base, amount: '101' }).success).toBe(false)
    expect(adjust.safeParse({ ...base, direction: 'in', amount: '101' }).success).toBe(true)
    expect(adjust.safeParse({ ...base, reason: '' }).success).toBe(false)
  })

  it('never sets an expected amount below what was already received', () => {
    const schema = expectedAmountSchema({ minPaise: 150000 })
    expect(schema.safeParse({ amount: '1500' }).success).toBe(true)
    expect(schema.safeParse({ amount: '1499.99' }).success).toBe(false)
    expect(expectedAmountSchema({ minPaise: 0 }).safeParse({ amount: '0' }).success).toBe(true)
  })
})

describe('expenses paid from the event fund (scenario 6)', () => {
  const form = (extra) => ({
    title: 'Hotel',
    amount: '3000',
    categoryId: 'c1',
    expenseDate: '2026-12-01',
    description: '',
    notes: '',
    payerMode: 'fund',
    payerId: '',
    payerRows: [
      { memberId: 'fund', amount: '' },
      { memberId: 'm1', amount: '' },
      { memberId: 'm2', amount: '' },
    ],
    splitType: 'equal',
    shareRows: ['m1', 'm2'].map((memberId) => ({
      memberId,
      selected: true,
      amount: '',
      percent: '',
      weight: '1',
    })),
    ...extra,
  })

  it('sends the whole amount as one fund payment', () => {
    expect(expenseSchema.safeParse(form()).success).toBe(true)
    expect(toExpenseValues(form()).payments).toEqual([{ memberId: 'fund', amount: '3000' }])
  })

  it('accepts a mixed payment: part fund, part personal', () => {
    const mixed = form({
      payerMode: 'multiple',
      payerRows: [
        { memberId: 'fund', amount: '2000' },
        { memberId: 'm1', amount: '1000' },
        { memberId: 'm2', amount: '' },
      ],
    })
    expect(expenseSchema.safeParse(mixed).success).toBe(true)
    expect(toExpenseValues(mixed).payments).toEqual([
      { memberId: 'fund', amount: '2000' },
      { memberId: 'm1', amount: '1000' },
    ])
  })
})

function memoryStore() {
  const rows = new Map()
  return {
    rows,
    put: async (row) => void rows.set(row.id, structuredClone(row)),
    get: async (id) => rows.get(id),
    delete: async (id) => void rows.delete(id),
    where: () => ({
      equals: (eventId) => ({ toArray: async () => [...rows.values()].filter((r) => r.eventId === eventId) }),
    }),
  }
}

describe('offline drafts (spec §18)', () => {
  const values = { memberId: 'm3', amount: '500', method: 'cash', paidOn: '2026-12-01' }

  it('keeps a draft as pending until the server records it, sending its own key', async () => {
    const store = memoryStore()
    const draft = await queueDraft(store, 'e1', values)
    expect((await listDrafts(store, 'e1'))[0]).toMatchObject({ status: 'pending', values })
    const send = vi.fn().mockResolvedValue({ id: 'p1' })
    expect(await syncDrafts(store, 'e1', send)).toEqual({ synced: 1, failed: 0, offline: false })
    expect(send).toHaveBeenCalledWith(values, { idempotencyKey: draft.id })
    expect(await listDrafts(store, 'e1')).toEqual([])
  })

  it('stops while still offline and keeps everything for later', async () => {
    const store = memoryStore()
    await queueDraft(store, 'e1', values)
    await queueDraft(store, 'e1', { ...values, memberId: 'm4' })
    const send = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await syncDrafts(store, 'e1', send)).toEqual({ synced: 0, failed: 0, offline: true })
    expect(send).toHaveBeenCalledTimes(1)
    expect(await listDrafts(store, 'e1')).toHaveLength(2)
  })

  it('marks a refused draft failed, can retry it with the same key, or discard it', async () => {
    const store = memoryStore()
    const draft = await queueDraft(store, 'e1', values)
    await syncDrafts(store, 'e1', vi.fn().mockRejectedValue(new Error('Ajith has already paid in full')))
    expect((await listDrafts(store, 'e1'))[0]).toMatchObject({
      status: 'failed',
      error: 'Ajith has already paid in full',
    })
    // A failed draft isn't sent again until retried.
    const send = vi.fn().mockResolvedValue({})
    await syncDrafts(store, 'e1', send)
    expect(send).not.toHaveBeenCalled()
    await retryDraft(store, draft.id)
    await syncDrafts(store, 'e1', send)
    expect(send).toHaveBeenCalledWith(values, { idempotencyKey: draft.id })
    const other = await queueDraft(store, 'e1', values)
    await discardDraft(store, other.id)
    expect(await listDrafts(store, 'e1')).toEqual([])
  })
})

describe('fundReport zero rows', () => {
  it('shows nothing out as 0, not -0', async () => {
    const { fundReport } = await import('@/features/collection/collectionRules')
    const zero = {
      balancePaise: 100,
      collectedPaise: 100,
      reversedPaise: 0,
      spentPaise: 0,
      refundedPaise: 0,
      carriedForwardPaise: 0,
      adjustedInPaise: 0,
      adjustedOutPaise: 0,
    }
    for (const [, paise] of fundReport(zero).rows) expect(Object.is(paise, -0)).toBe(false)
  })
})
