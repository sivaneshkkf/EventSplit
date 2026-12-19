import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { buildReportPdf } from '@/features/reports/exportPdf'
import { buildReportWorkbook } from '@/features/reports/exportExcel'
import { buildEventReport, eventCounts, fileSlug, monthlySeries } from '@/features/reports/reportRules'
import { reportRows } from '@/features/reports/reportRows'
import { formatMoneyCode } from '@/utils/money'

const FOOD = { id: 'c-food', name: 'Food and Drinks', icon: 'utensils' }
const HOTEL = { id: 'c-hotel', name: 'Accommodation', icon: 'bed-double' }
const expense = (id, extra) => ({
  id,
  status: 'approved',
  created_at: `2027-01-10T0${id.length}:00:00Z`,
  payments: [],
  splits: [],
  ...extra,
})
const EXPENSES = [
  expense('e2', {
    title: 'Dinner',
    amount: 900,
    expense_date: '2027-01-11',
    category_id: 'c-food',
    category: FOOD,
    payments: [{ member_id: 'm2', amount: 900 }],
    splits: [
      { member_id: 'm1', share_amount: 450 },
      { member_id: 'm2', share_amount: 450 },
    ],
  }),
  expense('e1', {
    title: 'Hotel',
    amount: 6000,
    expense_date: '2027-01-10',
    category_id: 'c-hotel',
    category: HOTEL,
    payments: [{ member_id: 'm1', amount: 6000 }],
    splits: [
      { member_id: 'm1', share_amount: 3000 },
      { member_id: 'm2', share_amount: 3000 },
    ],
  }),
  expense('e3', { title: 'Snacks', amount: 100.5, expense_date: '2027-01-09', status: 'pending', category: FOOD }),
  expense('e4', { title: 'Old', amount: 50, expense_date: '2027-01-08', status: 'voided', category: FOOD }),
]
const BALANCES = [
  {
    memberId: 'm1',
    name: 'Siva',
    paidPaise: 600000,
    sharePaise: 345000,
    sentPaise: 0,
    receivedPaise: 100000,
    netPaise: 155000,
  },
  {
    memberId: 'm2',
    name: 'Arun',
    paidPaise: 90000,
    sharePaise: 345000,
    sentPaise: 100000,
    receivedPaise: 0,
    netPaise: -155000,
  },
]
const SETTLEMENTS = [
  {
    id: 's2',
    from_member_id: 'm2',
    to_member_id: 'm1',
    amount: 500,
    status: 'pending',
    payment_method: 'upi',
    paid_at: '2027-01-13T10:00:00Z',
    created_at: '2027-01-13T10:00:00Z',
  },
  {
    id: 's1',
    from_member_id: 'm2',
    to_member_id: 'm1',
    amount: 1000,
    status: 'confirmed',
    payment_method: 'cash',
    paid_at: '2027-01-12T10:00:00Z',
    created_at: '2027-01-12T10:00:00Z',
  },
]
const ROSTER = [
  { id: 'm1', display_name: 'Siva', role: 'organizer', status: 'active' },
  { id: 'm2', display_name: 'Arun', role: 'admin', status: 'active' },
  { id: 'm3', display_name: 'Bala', role: 'participant', status: 'invited' },
  { id: 'm4', display_name: 'Gone', role: 'participant', status: 'removed' },
]
const report = buildEventReport({ expenses: EXPENSES, balances: BALANCES, settlements: SETTLEMENTS, roster: ROSTER })
const EVENT = {
  name: 'Ooty Trip',
  currency: 'INR',
  start_date: '2027-01-10',
  end_date: '2027-01-12',
  status: 'active',
  location: 'Ooty',
}
const nameOf = (id) => ROSTER.find((m) => m.id === id)?.display_name ?? 'Someone'

describe('buildEventReport', () => {
  it('summarises approved expenses and confirmed payments (spec §10.1)', () => {
    expect(report.summary).toEqual({
      totalPaise: 690000,
      participantCount: 3,
      expenseCount: 2,
      pendingExpenseCount: 1,
      averagePaise: 345000,
      paidPaise: 690000,
      sharedPaise: 690000,
      outstandingPaise: 155000,
      settledPaise: 100000,
    })
  })

  it('breaks spending down by category, largest first (spec §10.2)', () => {
    expect(report.categories.map((c) => [c.name, c.amountPaise, c.count, Math.round(c.percent)])).toEqual([
      ['Accommodation', 600000, 1, 87],
      ['Food and Drinks', 90000, 1, 13],
    ])
  })

  it('lists every expense in date order, with its status (spec §10.4)', () => {
    expect(report.history.map((e) => e.title)).toEqual(['Old', 'Snacks', 'Hotel', 'Dinner'])
  })

  it('reports settlements (spec §10.5)', () => {
    expect(report.settlement).toMatchObject({
      owedPaise: 155000,
      receivedPaise: 100000,
      pendingPaise: 50000,
      pendingCount: 1,
      confirmedCount: 1,
    })
    expect(report.settlement.history.map((s) => s.id)).toEqual(['s1', 's2'])
  })

  it('handles an event with nothing in it', () => {
    const empty = buildEventReport({})
    expect(empty.summary.averagePaise).toBe(0)
    expect(empty.categories).toEqual([])
  })
})

describe('dashboard helpers', () => {
  it('fills twelve months, ending now or at the latest expense', () => {
    const now = new Date(2026, 11, 17)
    const series = monthlySeries(
      [
        { currency: 'INR', month: '2026-06', amountPaise: 500 },
        { currency: 'USD', month: '2026-06', amountPaise: 9 },
      ],
      'INR',
      now,
    )
    expect(series).toHaveLength(12)
    expect(series[0].month).toBe('2026-01')
    expect(series[11].month).toBe('2026-12')
    expect(series.find((m) => m.month === '2026-06').amountPaise).toBe(500)
    expect(series.reduce((s, m) => s + m.amountPaise, 0)).toBe(500)

    const ahead = monthlySeries([{ currency: 'INR', month: '2027-03', amountPaise: 100 }], 'INR', now)
    expect(ahead[11].month).toBe('2027-03')
    expect(ahead[0].month).toBe('2026-04')
  })

  it('counts events by status', () => {
    expect(
      eventCounts([{ status: 'active' }, { status: 'upcoming' }, { status: 'active' }, { status: 'draft' }]),
    ).toEqual({
      total: 4,
      active: 2,
      upcoming: 1,
      completed: 0,
    })
    expect(eventCounts(undefined).total).toBe(0)
  })

  it('makes safe file names', () => {
    expect(fileSlug('Ooty Trip 2027!')).toBe('ooty-trip-2027')
    expect(fileSlug('Café ☕ / Goa')).toBe('cafe-goa')
    expect(fileSlug('***')).toBe('event')
  })

  it('formats money with the currency code for exports', () => {
    expect(formatMoneyCode(123450, 'INR')).toBe('INR 1,234.50')
    expect(formatMoneyCode(5, 'USD')).toBe('USD 0.05')
  })
})

describe('exports', () => {
  const rows = reportRows(report, { event: EVENT, roster: ROSTER, nameOf, generatedAt: new Date(2027, 0, 14) })

  it('hold the same rows for PDF and Excel', () => {
    expect(rows.participants.map((p) => p.name)).toEqual(['Siva', 'Arun', 'Bala'])
    expect(rows.participants[2].status).toBe('Not joined yet')
    expect(rows.expenses[2]).toMatchObject({ title: 'Hotel', paidBy: 'Siva', amountPaise: 600000, status: 'Approved' })
    expect(rows.settlements[0]).toMatchObject({ from: 'Arun', to: 'Siva', method: 'Cash', status: 'Confirmed' })
    expect(rows.members.map((m) => m.word)).toEqual(['Gets back', 'Owes'])
    expect(rows.details).toContainEqual(['Location', 'Ooty'])
  })

  it('add the collection, fund report, ledger and statements when there is a fund', async () => {
    const collection = {
      settings: { enabled: true, status: 'active' },
      fund: {
        balancePaise: 50000,
        collectedPaise: 200000,
        reversedPaise: 0,
        spentPaise: 150000,
        refundedPaise: 0,
        carriedForwardPaise: 0,
        adjustedInPaise: 0,
        adjustedOutPaise: 0,
      },
      members: [{ memberId: 'm1', name: 'Siva', expectedPaise: 200000, receivedPaise: 200000, paymentCount: 1 }],
    }
    const ledger = [
      {
        transaction_type: 'collection',
        direction: 'in',
        amountPaise: 200000,
        balancePaise: 200000,
        description: 'From Siva',
        transaction_date: '2027-01-10',
      },
      {
        transaction_type: 'expense',
        direction: 'out',
        amountPaise: 150000,
        balancePaise: 50000,
        description: 'Hotel',
        transaction_date: '2027-01-11',
      },
    ]
    const withFund = reportRows(report, { event: EVENT, roster: ROSTER, nameOf, collection, ledger, balances: [] })
    expect(withFund.collection[0]).toMatchObject({ name: 'Siva', pendingPaise: 0, status: 'Paid' })
    expect(withFund.fund.at(-1)).toEqual({ item: 'Closing balance', paise: 50000 })
    expect(withFund.ledger[1]).toMatchObject({ type: 'Expense', outPaise: 150000, balancePaise: 50000 })
    expect(rows.collection).toBeUndefined()
    expect(buildReportPdf(withFund, 'INR').size).toBeGreaterThan(1000)
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(await (await buildReportWorkbook(withFund, 'INR')).arrayBuffer())
    expect(workbook.worksheets.map((ws) => ws.name)).toEqual(
      expect.arrayContaining(['Initial collection', 'Event fund', 'Fund ledger', 'Participant statements']),
    )
  })

  it('builds a PDF', async () => {
    const blob = buildReportPdf(rows, 'INR')
    expect(blob.type).toBe('application/pdf')
    const text = await blob.text()
    expect(text.startsWith('%PDF-')).toBe(true)
    expect(text).toContain('Ooty Trip')
    expect(text).toContain('INR 6,000.00')
  })

  it('builds an Excel workbook with numeric amounts', async () => {
    const blob = await buildReportWorkbook(rows, 'INR')
    const book = new ExcelJS.Workbook()
    await book.xlsx.load(await blob.arrayBuffer())
    expect(book.worksheets.map((w) => w.name)).toEqual([
      'Summary',
      'Participants',
      'Categories',
      'Members',
      'Expenses',
      'Settlements',
    ])
    const expenses = book.getWorksheet('Expenses')
    expect(expenses.getRow(1).getCell(5).value).toBe('Amount (INR)')
    expect(expenses.getRow(4).getCell(2).value).toBe('Hotel')
    expect(expenses.getRow(4).getCell(5).value).toBe(6000)
    expect(expenses.getColumn(5).numFmt).toBe('#,##0.00')
    expect(book.getWorksheet('Members').getRow(3).getCell(6).value).toBe(-1550)
  })
})
