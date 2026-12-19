import { toPaise } from '@/utils/money'

/**
 * Event report (spec §10), built from data members can already read:
 * expenses (listExpenses), balances (get_event_balances) and payments
 * (listSettlements). Pure, so the screen, the PDF and the Excel file all
 * show the same numbers. Amounts are integer paise.
 *
 * Totals count approved expenses and confirmed payments only, like the
 * balances. The history lists every expense with its status.
 */
export function buildEventReport({ expenses = [], balances = [], settlements = [], roster = [] }) {
  const approved = expenses.filter((e) => e.status === 'approved')
  const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0)
  const totalPaise = sum(approved, (e) => toPaise(e.amount))
  const paidPaise = sum(approved, (e) => sum(e.payments ?? [], (p) => toPaise(p.amount)))
  const sharedPaise = sum(approved, (e) => sum(e.splits ?? [], (s) => toPaise(s.share_amount)))

  const categoryMap = new Map()
  for (const e of approved) {
    const key = e.category_id ?? 'none'
    const row = categoryMap.get(key) ?? {
      categoryId: key,
      name: e.category?.name ?? 'Uncategorised',
      icon: e.category?.icon ?? null,
      amountPaise: 0,
      count: 0,
    }
    row.amountPaise += toPaise(e.amount)
    row.count += 1
    categoryMap.set(key, row)
  }
  const categories = [...categoryMap.values()]
    .map((c) => ({ ...c, percent: totalPaise ? (c.amountPaise / totalPaise) * 100 : 0 }))
    .sort((a, b) => b.amountPaise - a.amountPaise || a.name.localeCompare(b.name))

  const members = [...balances].sort((a, b) => b.netPaise - a.netPaise || a.name.localeCompare(b.name))
  const outstandingPaise = sum(balances, (b) => Math.max(0, b.netPaise))

  const confirmed = settlements.filter((s) => s.status === 'confirmed')
  const pending = settlements.filter((s) => s.status === 'pending')
  const chronological = (a, b, dateA, dateB) =>
    String(dateA).localeCompare(String(dateB)) || String(a.created_at).localeCompare(String(b.created_at))

  return {
    summary: {
      totalPaise,
      participantCount: roster.filter((m) => m.status === 'active' || m.status === 'invited').length,
      expenseCount: approved.length,
      pendingExpenseCount: expenses.filter((e) => e.status === 'pending').length,
      averagePaise: approved.length ? Math.round(totalPaise / approved.length) : 0,
      paidPaise,
      sharedPaise,
      outstandingPaise,
      settledPaise: sum(confirmed, (s) => toPaise(s.amount)),
    },
    categories,
    members,
    history: [...expenses].sort((a, b) => chronological(a, b, a.expense_date, b.expense_date)),
    settlement: {
      owedPaise: outstandingPaise,
      receivedPaise: sum(confirmed, (s) => toPaise(s.amount)),
      pendingPaise: sum(pending, (s) => toPaise(s.amount)),
      pendingCount: pending.length,
      confirmedCount: confirmed.length,
      history: [...settlements].sort((a, b) =>
        chronological(a, b, a.paid_at ?? a.created_at, b.paid_at ?? b.created_at),
      ),
    },
  }
}

/** "Ooty Trip 2027!" → "ooty-trip-2027" for file names. */
export function fileSlug(name) {
  const slug = String(name ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return slug || 'event'
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

/**
 * Twelve months of spending for one currency, ending at the current month or
 * the latest month with an expense, whichever is later (trips are often
 * dated ahead). Missing months are zero. → [{ month: 'YYYY-MM', label, amountPaise }]
 */
export function monthlySeries(monthly, currency, now = new Date()) {
  const rows = (monthly ?? []).filter((m) => m.currency === currency)
  const latest = rows.reduce((max, m) => (m.month > max ? m.month : max), monthKey(now))
  const [year, month] = latest.split('-').map(Number)
  const amounts = new Map(rows.map((m) => [m.month, m.amountPaise]))
  const label = new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit' })
  return Array.from({ length: 12 }, (_, i) => {
    const date = new Date(year, month - 12 + i, 1)
    const key = monthKey(date)
    return { month: key, label: label.format(date), amountPaise: amounts.get(key) ?? 0 }
  })
}

/** Event counts for the dashboard cards, from list_my_events. */
export function eventCounts(events) {
  const list = events ?? []
  const count = (status) => list.filter((e) => e.status === status).length
  return { total: list.length, active: count('active'), upcoming: count('upcoming'), completed: count('completed') }
}
