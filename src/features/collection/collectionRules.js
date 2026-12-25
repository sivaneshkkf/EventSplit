import { paiseAtRate } from '@/utils/childRates'
import { todayISO } from '@/utils/dates'
import { toPaise } from '@/utils/money'
import { isMoney } from '@/validations/expense.schemas'

/**
 * Pure rules behind the initial collection screens. Who may do what mirrors
 * the RPCs in migration 20261217180000; the server checks everything again.
 * All money is integer paise.
 */

export const COLLECTION_DEFAULTS = { enabled: false, collectionType: 'fixed', defaultAmount: '', deadline: '' }

const READ_ONLY_EVENTS = ['cancelled', 'archived', 'completed']

export const COLLECTION_STATUS = {
  paid: { label: 'Paid', tone: 'receive' },
  partial: { label: 'Partial', tone: 'pending' },
  unpaid: { label: 'Pending', tone: 'pay' },
  none: { label: 'Not required', tone: 'muted' },
}

export const COLLECTION_FILTERS = [
  { value: '', label: 'Everyone' },
  { value: 'paid', label: 'Paid' },
  { value: 'partial', label: 'Partial' },
  { value: 'unpaid', label: 'Pending' },
]

export const COLLECTION_SORTS = [
  { value: 'received', label: 'Most received' },
  { value: 'pending', label: 'Most pending' },
  { value: 'name', label: 'Name' },
  { value: 'status', label: 'Status' },
]

export const remainingPaise = (m) => Math.max(0, m.expectedPaise - m.receivedPaise)

/** paid / partial / unpaid, or none when nothing is expected and nothing was paid. */
export function collectionStatus(m) {
  if (m.expectedPaise === 0 && m.receivedPaise === 0) return 'none'
  if (m.receivedPaise >= m.expectedPaise) return 'paid'
  if (m.receivedPaise > 0) return 'partial'
  return 'unpaid'
}

/** "70.83" for 8,500 of 12,000 (rounded down, so it never shows 100 before it's done). */
export function percentText(part, whole) {
  if (!whole) return '0'
  const hundredths = Math.floor((part * 10000) / whole)
  const whole100 = Math.floor(hundredths / 100)
  const rest = hundredths % 100
  return rest ? `${whole100}.${String(rest).padStart(2, '0').replace(/0$/, '')}` : String(whole100)
}

/** Totals for the overview cards and progress bar. */
export function collectionSummary(members) {
  const summary = {
    expectedPaise: 0,
    receivedPaise: 0,
    remainingPaise: 0,
    paidCount: 0,
    partialCount: 0,
    unpaidCount: 0,
    people: 0,
  }
  for (const m of members ?? []) {
    summary.expectedPaise += m.expectedPaise
    summary.receivedPaise += Math.min(m.receivedPaise, m.expectedPaise)
    summary.remainingPaise += remainingPaise(m)
    summary.people += 1
    const status = collectionStatus(m)
    if (status === 'paid') summary.paidCount += 1
    if (status === 'partial') summary.partialCount += 1
    if (status === 'unpaid') summary.unpaidCount += 1
  }
  summary.percent = percentText(summary.receivedPaise, summary.expectedPaise)
  summary.complete = summary.expectedPaise > 0 && summary.remainingPaise === 0
  return summary
}

const STATUS_ORDER = { unpaid: 0, partial: 1, paid: 2, none: 3 }

export function filterCollectionRows(members, { query = '', status = '', sort = 'name' } = {}) {
  const q = query.trim().toLowerCase()
  const rows = (members ?? []).filter((m) => {
    if (status && collectionStatus(m) !== status) return false
    return !q || m.name.toLowerCase().includes(q)
  })
  const byName = (a, b) => a.name.localeCompare(b.name)
  const sorters = {
    name: byName,
    pending: (a, b) => remainingPaise(b) - remainingPaise(a) || byName(a, b),
    received: (a, b) => b.receivedPaise - a.receivedPaise || byName(a, b),
    status: (a, b) => STATUS_ORDER[collectionStatus(a)] - STATUS_ORDER[collectionStatus(b)] || byName(a, b),
  }
  return rows.sort(sorters[sort] ?? byName)
}

/** What `me` may do on the collection screens (the database decides again). */
export function collectionPermissions(me, settings) {
  const role = me?.role
  const writable = Boolean(me) && !READ_ONLY_EVENTS.includes(me.event?.status)
  const on = Boolean(settings?.enabled)
  const open = on && settings.status === 'active'
  const organizer = role === 'organizer'
  const manager = organizer || role === 'admin'
  return {
    configure: writable && organizer && (!on || open),
    record: writable && manager && open,
    adjustExpected: writable && organizer && open,
    reverse: writable && organizer && on,
    refund: writable && organizer && on,
    adjust: writable && organizer && on,
    close: writable && organizer && on,
    viewAllHistory: manager,
  }
}

export function isOverdue(settings, today = todayISO()) {
  return Boolean(settings?.deadline && settings.status === 'active' && settings.deadline < today)
}

/**
 * Expected total before saving: people × amount, or null if the amount isn't
 * valid yet. `childRates`: the percentages of the children among them.
 */
export function expectedPreview(amount, people, childRates = []) {
  if (!isMoney(amount)) return null
  try {
    const paise = toPaise(String(amount).trim())
    const adults = Math.max(1, people) - childRates.length
    return childRates.reduce((sum, rate) => sum + paiseAtRate(paise, rate), paise * adults)
  } catch {
    return null
  }
}

/**
 * Quick entry rows → items to send. rows: [{ memberId, amount, reference }], blanks and zeros skipped.
 * Returns { items, errors: { [memberId]: message }, totalPaise, count }.
 */
export function bulkItems(rows, membersById) {
  const items = []
  const errors = {}
  let totalPaise = 0
  for (const row of rows ?? []) {
    const text = String(row.amount ?? '').trim()
    if (!text) continue
    if (!isMoney(text)) {
      errors[row.memberId] = 'Use a number with up to 2 decimals'
      continue
    }
    const amountPaise = toPaise(text)
    if (amountPaise === 0) continue
    const member = membersById.get(row.memberId)
    const left = member ? remainingPaise(member) : 0
    if (amountPaise > left) {
      errors[row.memberId] = left ? 'More than they still owe' : 'Already paid in full'
      continue
    }
    items.push({ ...row, amount: text, amountPaise })
    totalPaise += amountPaise
  }
  return { items, errors, totalPaise, count: items.length }
}

export const LEDGER_LABELS = {
  collection: 'Collection',
  reversal: 'Reversal',
  refund: 'Refund',
  adjustment: 'Adjustment',
  expense: 'Expense',
  expense_return: 'Expense returned',
}

/** One row per member for the participant financial statement (report and exports). */
export function memberStatements(collection, balances) {
  const byId = new Map((balances ?? []).map((b) => [b.memberId, b]))
  const people = new Map((collection?.members ?? []).map((m) => [m.memberId, m]))
  for (const b of balances ?? []) if (!people.has(b.memberId)) people.set(b.memberId, null)
  return [...people.keys()]
    .map((memberId) => {
      const c = people.get(memberId)
      const b = byId.get(memberId)
      return {
        memberId,
        name: c?.name ?? b?.name ?? 'Someone',
        expectedPaise: c?.expectedPaise ?? 0,
        contributedPaise: b?.contributedPaise ?? c?.receivedPaise ?? 0,
        returnedPaise: b?.returnedPaise ?? 0,
        personalPaise: b?.paidPaise ?? 0,
        sharePaise: b?.sharePaise ?? 0,
        netPaise: b?.netPaise ?? 0,
      }
    })
    .filter((s) => s.expectedPaise || s.contributedPaise || s.returnedPaise || s.personalPaise || s.sharePaise)
    .sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * The fund report (INITIAL_COLLECTION_SPEC §15): opening balance, money in and
 * out by kind, closing balance. Every figure is the server's; `difference` is
 * 0 unless the parts and the reported balance disagree (shown, never hidden).
 */
export function fundReport(fund) {
  if (!fund) return null
  const rows = [
    ['Opening balance', 0],
    ['Collections received', fund.collectedPaise],
    ['Collections reversed', -fund.reversedPaise],
    ['Spent on expenses', -fund.spentPaise],
    ['Refunded to participants', -fund.refundedPaise],
    ['Carried forward', -fund.carriedForwardPaise],
    ['Adjustments in', fund.adjustedInPaise],
    ['Adjustments out', -fund.adjustedOutPaise],
  ].map(([label, paise]) => [label, paise || 0]) // -0 would print as "-₹0.00"
  const computed = rows.reduce((sum, [, paise]) => sum + paise, 0)
  return {
    rows: [...rows, ['Closing balance', fund.balancePaise]],
    closingPaise: fund.balancePaise,
    difference: fund.balancePaise - computed,
  }
}

export const PAYMENT_HISTORY_DEFAULTS = { query: '', method: '', from: '', to: '', showReversed: true }

/**
 * Filters the payment history (list_collection_payments rows): participant
 * name, method, a date range (inclusive, YYYY-MM-DD) and whether reversed
 * payments are shown. Keeps the server's order (newest first).
 */
export function filterPaymentHistory(
  payments,
  { query = '', method = '', from = '', to = '', showReversed = true } = {},
) {
  const needle = query.trim().toLowerCase()
  return (payments ?? []).filter(
    (p) =>
      (!needle || (p.member_name ?? '').toLowerCase().includes(needle)) &&
      (!method || p.payment_method === method) &&
      (!from || p.payment_date >= from) &&
      (!to || p.payment_date <= to) &&
      (showReversed || p.status !== 'reversed'),
  )
}

/** Total of the received (not reversed) payments in a list, in paise. */
export const receivedTotalPaise = (payments) =>
  (payments ?? []).reduce((sum, p) => sum + (p.status === 'received' ? p.amountPaise : 0), 0)
