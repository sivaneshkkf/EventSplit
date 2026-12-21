import { describe, expect, it } from 'vitest'
import {
  expenseCandidates,
  expenseHistory,
  expensePermissions,
  expenseToForm,
  expenseTotals,
  filterExpenses,
  EXPENSE_FILTER_DEFAULTS,
  myShare,
  newExpenseForm,
  paidThroughLabel,
  payerLabel,
  paymentSource,
} from '@/features/expense-management/expenseRules'
import { toExpenseArgs } from '@/services/expense.service'
import { getErrorMessage } from '@/utils/errors'
import { formatFileSize } from '@/utils/files'
import { expenseSchema, payerProgress, previewSplit, toExpenseValues } from '@/validations/expense.schemas'

const ROSTER = [
  { id: 'a', display_name: 'Asha', role: 'organizer', status: 'active' },
  { id: 'b', display_name: 'Bala', role: 'admin', status: 'active' },
  { id: 'c', display_name: 'Chitra', role: 'participant', status: 'invited' },
  { id: 'd', display_name: 'Dev', role: 'participant', status: 'left' },
]
const ME = { id: 'a', role: 'organizer', event: { status: 'active' } }
const candidates = expenseCandidates(ROSTER)

function form(overrides = {}) {
  return { ...newExpenseForm(ME, candidates), title: 'Dinner', amount: '1000', categoryId: 'cat', ...overrides }
}
const issues = (values) => {
  const result = expenseSchema.safeParse(values)
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
}

describe('expense form schema', () => {
  it('accepts the defaults: you paid, everyone shares equally', () => {
    expect(issues(form())).toEqual([])
    const values = toExpenseValues(form())
    expect(values.payments).toEqual([{ memberId: 'a', amount: '1000' }])
    expect(values.splits.map((s) => s.memberId)).toEqual(['a', 'b', 'c'])
  })

  it('previews each share in paise, with the extra paisa to the smallest id', () => {
    expect(previewSplit(form()).shares).toEqual({ a: 33334, b: 33333, c: 33333 })
  })

  it('needs a title, a valid amount, a category and a date', () => {
    const found = issues(form({ title: ' ', amount: '10.555', categoryId: '', expenseDate: '' }))
    expect(found).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^title:/),
        expect.stringMatching(/^amount: Enter an amount like/),
        expect.stringMatching(/^categoryId:/),
        expect.stringMatching(/^expenseDate:/),
      ]),
    )
  })

  it('checks that several payers add up to the amount', () => {
    const several = form({
      payerMode: 'multiple',
      payerRows: [
        { memberId: 'a', amount: '600' },
        { memberId: 'b', amount: '300' },
        { memberId: 'c', amount: '' },
      ],
    })
    expect(payerProgress(several)).toEqual({ paidPaise: 90000, leftPaise: 10000 })
    expect(issues(several)).toEqual(['payerRows: What the payers paid must add up to the amount.'])
    several.payerRows[1].amount = '400'
    expect(issues(several)).toEqual([])
    expect(toExpenseValues(several).payments).toEqual([
      { memberId: 'a', amount: '600' },
      { memberId: 'b', amount: '400' },
    ])
  })

  it('needs at least one person sharing', () => {
    const nobody = form()
    nobody.shareRows.forEach((row) => (row.selected = false))
    expect(issues(nobody)).toEqual(['shareRows: Select at least one person to share this expense.'])
  })

  it('validates percentages, custom amounts and weights', () => {
    const pct = form({ splitType: 'percentage' })
    pct.shareRows[0].percent = '50'
    pct.shareRows[1].percent = '30'
    pct.shareRows[2].percent = '10'
    expect(issues(pct)).toEqual(['shareRows: Percentages add up to 90.00%, not 100%'])
    pct.shareRows[2].percent = '20'
    expect(issues(pct)).toEqual([])
    expect(previewSplit(pct).shares).toEqual({ a: 50000, b: 30000, c: 20000 })

    const custom = form({ splitType: 'custom' })
    custom.shareRows[0].amount = '500'
    custom.shareRows[1].amount = '500.001'
    custom.shareRows[2].amount = '0'
    expect(issues(custom)).toEqual(['shareRows.1.amount: At most 2 decimals.'])
    custom.shareRows[1].amount = '400'
    expect(issues(custom)[0]).toMatch(/Shares add up to 900.00, but the expense is 1000.00/)

    const weighted = form({ splitType: 'weighted' })
    weighted.shareRows[2].weight = '0.5'
    expect(previewSplit(weighted).shares).toEqual({ a: 40000, b: 40000, c: 20000 })
    weighted.shareRows[2].weight = '0'
    expect(issues(weighted)).toEqual(['shareRows: Every share must be greater than zero.'])
  })

  it('turns form values into RPC arguments with exact decimals', () => {
    const pct = form({ splitType: 'percentage', amount: '1000.5' })
    pct.shareRows[0].percent = '60'
    pct.shareRows[1].percent = '40'
    pct.shareRows[2].selected = false
    expect(toExpenseArgs(toExpenseValues(pct))).toMatchObject({
      p_title: 'Dinner',
      p_amount: '1000.50',
      p_payments: [{ member_id: 'a', amount: '1000.50' }],
      p_split_type: 'percentage',
      p_splits: [
        { member_id: 'a', percentage: '60' },
        { member_id: 'b', percentage: '40' },
      ],
      p_description: null,
    })
  })
})

describe('editing', () => {
  const expense = {
    id: 'e1',
    title: 'Hotel',
    amount: 6000,
    category_id: 'cat',
    expense_date: '2027-01-10',
    description: null,
    notes: 'Room 12',
    payments: [
      { member_id: 'a', amount: 4000 },
      { member_id: 'd', amount: 2000 },
    ],
    splits: [
      { member_id: 'a', share_amount: 3000, split_type: 'custom' },
      { member_id: 'd', share_amount: 3000, split_type: 'custom' },
    ],
  }

  it('keeps members who left on expenses they are already in', () => {
    expect(expenseCandidates(ROSTER, expense).map((m) => m.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(candidates.map((m) => m.id)).toEqual(['a', 'b', 'c'])
  })

  it('loads an expense back into the form unchanged', () => {
    const values = expenseToForm(expense, expenseCandidates(ROSTER, expense))
    expect(values.payerMode).toBe('multiple')
    expect(values.splitType).toBe('custom')
    expect(issues(values)).toEqual([])
    const back = toExpenseValues(values)
    expect(back.payments).toEqual([
      { memberId: 'a', amount: '4000.00' },
      { memberId: 'd', amount: '2000.00' },
    ])
    expect(back.splits.map((s) => [s.memberId, s.amount])).toEqual([
      ['a', '3000.00'],
      ['d', '3000.00'],
    ])
  })
})

describe('expensePermissions', () => {
  const exp = (status, submitted_by = 'p') => ({ status, submitted_by })
  const on = (p) =>
    Object.keys(p)
      .filter((k) => p[k])
      .sort()
  const org = { id: 'o', role: 'organizer', event: { status: 'active' } }
  const adm = { id: 'x', role: 'admin', event: { status: 'active' } }
  const par = { id: 'p', role: 'participant', event: { status: 'active' } }

  it('organizer edits, reviews others and voids', () => {
    expect(on(expensePermissions(org, exp('pending')))).toEqual(['approve', 'edit', 'receipts', 'reject', 'void'])
    expect(on(expensePermissions(org, exp('approved')))).toEqual(['edit', 'receipts', 'void'])
    expect(on(expensePermissions(org, exp('pending', 'o')))).toEqual(['edit', 'receipts', 'void'])
  })

  it('admins review and edit but never void', () => {
    expect(on(expensePermissions(adm, exp('pending')))).toEqual(['approve', 'edit', 'receipts', 'reject'])
  })

  it('participants edit their own while pending or rejected', () => {
    expect(on(expensePermissions(par, exp('pending')))).toEqual(['edit', 'receipts'])
    expect(on(expensePermissions(par, exp('rejected')))).toEqual(['edit', 'receipts'])
    expect(on(expensePermissions(par, exp('approved')))).toEqual(['receipts'])
    expect(on(expensePermissions(par, exp('pending', 'o')))).toEqual([])
  })

  it('nothing on voided expenses or archived events', () => {
    expect(on(expensePermissions(org, exp('voided')))).toEqual([])
    expect(on(expensePermissions({ ...org, event: { status: 'archived' } }, exp('pending')))).toEqual([])
  })
})

describe('list helpers', () => {
  const list = [
    {
      id: '1',
      title: 'Hotel',
      amount: 6000,
      status: 'approved',
      category_id: 'h',
      expense_date: '2027-01-10',
      submitted_by: 'a',
      payments: [{ member_id: 'a', amount: 6000 }],
      splits: [
        { member_id: 'a', share_amount: 3000 },
        { member_id: 'b', share_amount: 3000 },
      ],
    },
    {
      id: '2',
      title: 'Petrol',
      amount: 1500.5,
      status: 'pending',
      category_id: 'f',
      expense_date: '2027-01-11',
      submitted_by: 'b',
      payments: [
        { member_id: 'b', amount: 1000 },
        { member_id: 'c', amount: 500.5 },
        { member_id: 'a', amount: 0.01 },
      ],
      splits: [{ member_id: 'b', share_amount: 1500.5 }],
    },
    {
      id: '3',
      title: 'Lunch',
      amount: 300,
      status: 'voided',
      category_id: 'f',
      expense_date: '2027-01-12',
      submitted_by: 'a',
      payments: [{ member_id: 'a', amount: 300 }],
      splits: [{ member_id: 'a', share_amount: 300 }],
    },
  ]
  const names = { a: 'Asha', b: 'Bala', c: 'Chitra' }
  const nameOf = (id) => names[id]
  const ids = (filters) =>
    filterExpenses(list, { ...EXPENSE_FILTER_DEFAULTS, ...filters }, { meId: 'c', nameOf }).map((e) => e.id)

  it('filters by search, category, status, dates and "mine"', () => {
    expect(ids({ query: 'pet' })).toEqual(['2'])
    expect(ids({ query: 'chitra' })).toEqual(['2'])
    expect(ids({ categoryId: 'f' })).toEqual(['2', '3'])
    expect(ids({ status: 'approved' })).toEqual(['1'])
    expect(ids({ from: '2027-01-11', to: '2027-01-11' })).toEqual(['2'])
    expect(ids({ mine: true })).toEqual(['2'])
  })

  it('totals approved and pending money only', () => {
    expect(expenseTotals(list)).toEqual({
      approvedPaise: 600000,
      fundPaise: 0,
      personalPaise: 600000,
      pendingPaise: 150050,
      pendingCount: 1,
    })
    expect(myShare(list[0], 'b')).toBe(300000)
    expect(myShare(list[0], 'c')).toBe(null)
  })

  const fundHotel = {
    id: '4',
    amount: 6000,
    status: 'approved',
    payments: [{ source: 'fund', member_id: null, amount: 6000 }],
    splits: [],
  }
  const mixedFuel = {
    id: '5',
    amount: 3000,
    status: 'approved',
    payments: [
      { source: 'fund', member_id: null, amount: 1000 },
      { source: 'member', member_id: 'b', amount: 2000 },
    ],
    splits: [],
  }

  it('tells where the money came from: event fund, personal, or both (spec §9)', () => {
    expect(paymentSource(fundHotel)).toBe('fund')
    expect(paymentSource(list[0])).toBe('personal')
    expect(paymentSource(mixedFuel)).toBe('mixed')
    expect(paidThroughLabel(fundHotel, nameOf)).toBe('Paid through: Event Fund')
    expect(paidThroughLabel(list[0], nameOf)).toBe('Paid by Asha')
    expect(paidThroughLabel(mixedFuel, nameOf)).toBe('Paid through: Event Fund and Bala')
  })

  it('splits the total into event-fund and personal money, by payment row', () => {
    const totals = expenseTotals([...list, fundHotel, mixedFuel])
    expect(totals.approvedPaise).toBe(1500000)
    expect(totals.fundPaise).toBe(700000)
    expect(totals.personalPaise).toBe(800000)
    expect(totals.fundPaise + totals.personalPaise).toBe(totals.approvedPaise)
  })

  it('filters by payment source', () => {
    const all = [...list, fundHotel, mixedFuel]
    const by = (source) =>
      filterExpenses(all, { ...EXPENSE_FILTER_DEFAULTS, source }, { meId: 'c', nameOf }).map((e) => e.id)
    expect(by('fund')).toEqual(['4'])
    expect(by('mixed')).toEqual(['5'])
    expect(by('personal')).toEqual(['1', '2', '3'])
  })

  it('names the payers, biggest first', () => {
    expect(payerLabel(list[0], nameOf)).toBe('Asha')
    expect(payerLabel(list[1], nameOf)).toBe('Bala + 2 more')
    expect(payerLabel({ payments: list[1].payments.slice(0, 2) }, nameOf)).toBe('Bala and Chitra')
  })

  it('builds the history newest first', () => {
    const history = expenseHistory(
      {
        status: 'approved',
        revisions: [
          { id: 'r1', revision_number: 1, changed_by: 'c', created_at: '2027-01-01T10:00:00Z' },
          { id: 'r2', revision_number: 3, changed_by: 'c', created_at: '2027-01-03T10:00:00Z' },
        ],
        approvals: [
          {
            id: 'p1',
            decision: 'rejected',
            reviewer_id: 'a',
            comments: 'Wrong amount',
            reviewed_at: '2027-01-02T10:00:00Z',
          },
        ],
      },
      nameOf,
    )
    expect(history.map((h) => h.text)).toEqual(['Edited by Chitra', 'Rejected by Asha', 'Added by Chitra'])
    expect(history[1].comment).toBe('Wrong amount')
  })
})

describe('small helpers', () => {
  it('formats file sizes', () => {
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(1536)).toBe('1.5 KB')
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5 MB')
  })

  it("shows our RPCs' permission messages but hides Postgres' own", () => {
    expect(getErrorMessage({ code: '42501', message: "You can't review your own expense" })).toBe(
      "You can't review your own expense",
    )
    expect(getErrorMessage({ code: '42501', message: 'permission denied for table expenses' })).toMatch(/permission/)
    expect(getErrorMessage({ code: 'PT409', message: 'Someone else changed this expense.' })).toBe(
      'Someone else changed this expense.',
    )
  })
})
