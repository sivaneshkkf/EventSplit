import { describe, expect, it } from 'vitest'
import {
  auditActionLabel,
  auditChanges,
  awaitingMyReview,
  balanceTone,
  maxPayment,
  paymentParties,
  recordMode,
  settlementPermissions,
  settlementSuggestions,
} from '@/features/settlement-management/settlementRules'
import { toSignedPaise } from '@/utils/money'
import { settlementSchema } from '@/validations/settlement.schemas'

const row = (memberId, netPaise, extra = {}) => ({
  memberId,
  name: memberId,
  netPaise,
  pendingOutPaise: 0,
  pendingInPaise: 0,
  hasAccount: true,
  ...extra,
})
// Spec §8: Siva +4000, Arun +2000, Ajith +1000, Anish −1000, Bala −3000, Kumar −3000
const SPEC = [
  row('siva', 400000),
  row('arun', 200000),
  row('ajith', 100000),
  row('anish', -100000),
  row('bala', -300000, { hasAccount: false }),
  row('kumar', -300000, { hasAccount: false }),
]
const me = (id, role = 'participant', status = 'active') => ({ id, role, event: { status } })

describe('toSignedPaise', () => {
  it('parses balances from the database, negative included', () => {
    expect(toSignedPaise('-1000.00')).toBe(-100000)
    expect(toSignedPaise('4000.5')).toBe(400050)
    expect(toSignedPaise(0)).toBe(0)
    expect(toSignedPaise('-0.00')).toBe(0)
  })
})

describe('suggestions', () => {
  it('match the corrected spec §9.1 table', () => {
    expect(settlementSuggestions(SPEC)).toEqual([
      { fromMemberId: 'bala', toMemberId: 'siva', amountPaise: 300000 },
      { fromMemberId: 'kumar', toMemberId: 'arun', amountPaise: 200000 },
      { fromMemberId: 'anish', toMemberId: 'ajith', amountPaise: 100000 },
      { fromMemberId: 'kumar', toMemberId: 'siva', amountPaise: 100000 },
    ])
  })

  it('count payments waiting for confirmation as done', () => {
    const balances = [
      row('siva', 300000, { pendingInPaise: 100000 }),
      row('bala', -300000, { pendingOutPaise: 100000 }),
    ]
    expect(settlementSuggestions(balances)).toEqual([{ fromMemberId: 'bala', toMemberId: 'siva', amountPaise: 200000 }])
  })

  it('are empty when everyone is settled', () => {
    expect(settlementSuggestions([row('a', 0), row('b', 0)])).toEqual([])
    expect(settlementSuggestions([])).toEqual([])
  })
})

describe('recording rules', () => {
  it('lets a debtor record only their own payments', () => {
    expect(paymentParties(me('bala'), SPEC)).toEqual({
      fromOptions: ['bala'],
      toOptions: ['siva', 'arun', 'ajith'],
      fixedFrom: 'bala',
      fixedTo: null,
    })
  })

  it('lets a creditor record money they received', () => {
    const parties = paymentParties(me('ajith'), SPEC)
    expect(parties.fixedTo).toBe('ajith')
    expect(parties.fromOptions).toEqual(['anish', 'bala', 'kumar'])
  })

  it('lets managers record between anyone, and settled participants nothing', () => {
    expect(paymentParties(me('arun', 'admin'), SPEC).fixedFrom).toBe(null)
    expect(paymentParties(me('zed'), [...SPEC, row('zed', 0)]).fromOptions).toEqual([])
  })

  it('caps a payment at what is owed on both sides', () => {
    expect(maxPayment(SPEC, 'bala', 'siva')).toBe(300000)
    expect(maxPayment(SPEC, 'anish', 'siva')).toBe(100000)
    expect(maxPayment(SPEC, 'kumar', 'ajith')).toBe(100000)
    expect(maxPayment(SPEC, 'siva', 'arun')).toBe(0)
    expect(maxPayment(SPEC, 'bala', 'bala')).toBe(0)
  })

  it('names who is recording', () => {
    expect(recordMode(me('bala'), 'bala', 'siva')).toBe('paid')
    expect(recordMode(me('siva'), 'bala', 'siva')).toBe('received')
    expect(recordMode(me('arun', 'admin'), 'bala', 'siva')).toBe('other')
  })

  it('words balances without relying on colour', () => {
    expect(balanceTone(1).label).toBe('Gets back')
    expect(balanceTone(-1).label).toBe('Owes')
    expect(balanceTone(0).label).toBe('Settled')
  })
})

describe('settlementPermissions', () => {
  const pending = {
    status: 'pending',
    from_member_id: 'anish',
    to_member_id: 'arun',
    created_by: 'anish',
    proof_path: null,
  }

  it('only the receiver confirms or rejects', () => {
    expect(settlementPermissions(me('arun', 'admin'), pending)).toMatchObject({ confirm: true, reject: true })
    expect(settlementPermissions(me('anish'), pending)).toMatchObject({
      confirm: false,
      reject: false,
      cancel: true,
      addProof: true,
    })
    expect(settlementPermissions(me('siva', 'organizer'), pending)).toMatchObject({ confirm: false, cancel: true })
    expect(settlementPermissions(me('ajith'), pending)).toEqual({
      confirm: false,
      reject: false,
      cancel: false,
      addProof: false,
    })
  })

  it('a manager reviews for a receiver without an account', () => {
    const toKumar = { ...pending, to_member_id: 'kumar' }
    expect(settlementPermissions(me('siva', 'organizer'), toKumar, { receiverHasAccount: false }).confirm).toBe(true)
    expect(settlementPermissions(me('ajith'), toKumar, { receiverHasAccount: false }).confirm).toBe(false)
  })

  it('nothing on settled payments or read-only events', () => {
    expect(settlementPermissions(me('arun'), { ...pending, status: 'confirmed' }).confirm).toBe(false)
    expect(settlementPermissions(me('arun', 'admin', 'archived'), pending).confirm).toBe(false)
    expect(settlementPermissions(me('anish'), { ...pending, proof_path: 'x' }).addProof).toBe(false)
  })

  it('lists what waits for my confirmation', () => {
    const list = [pending, { ...pending, to_member_id: 'kumar' }, { ...pending, status: 'confirmed' }]
    expect(awaitingMyReview(list, me('arun', 'admin'), SPEC)).toHaveLength(2)
    expect(awaitingMyReview(list, me('arun'), SPEC)).toHaveLength(1)
    expect(awaitingMyReview(list, me('siva', 'organizer'), SPEC)).toHaveLength(1)
    expect(awaitingMyReview(list, me('ajith'), SPEC)).toHaveLength(0)
  })
})

describe('audit log helpers', () => {
  it('labels actions', () => {
    expect(auditActionLabel('settlement.confirmed')).toBe('Confirmed a payment')
    expect(auditActionLabel('something.new_thing')).toBe('Something new thing')
  })

  it('lists only the fields that changed', () => {
    expect(auditChanges({ status: 'pending', id: 1 }, { status: 'confirmed', id: 2 })).toEqual([
      { key: 'status', before: 'pending', after: 'confirmed' },
    ])
    expect(auditChanges(null, { amount: 5 })).toEqual([{ key: 'amount', before: undefined, after: 5 }])
  })
})

describe('settlementSchema', () => {
  const schema = settlementSchema({ maxPaise: (from, to) => maxPayment(SPEC, from, to) })
  const base = {
    fromMemberId: 'bala',
    toMemberId: 'siva',
    amount: '3000',
    method: 'upi',
    paidOn: '2026-01-01',
    reference: '',
    notes: '',
  }
  const errors = (values) => schema.safeParse({ ...base, ...values }).error?.issues.map((i) => i.message) ?? []

  it('accepts full and part payments', () => {
    expect(errors({})).toEqual([])
    expect(errors({ amount: '1000.50' })).toEqual([])
  })

  it('refuses overpayment, zero, bad amounts and the future', () => {
    expect(errors({ amount: '3000.01' })[0]).toMatch(/more than is outstanding. At most ₹3,000.00/)
    expect(errors({ amount: '0' })[0]).toMatch(/greater than zero/)
    expect(errors({ amount: '10.005' })[0]).toMatch(/at most 2 decimals/)
    expect(errors({ paidOn: '2999-01-01' })[0]).toMatch(/future/)
    expect(errors({ toMemberId: 'bala' })[0]).toMatch(/themselves/)
    expect(errors({ fromMemberId: 'siva', toMemberId: 'arun' })[0]).toMatch(/Nothing is owed/)
  })
})
