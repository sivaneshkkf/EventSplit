import { FUND_PAYER_ID } from '@/config/constants'
import { memberWeight } from '@/utils/childRates'
import { todayISO } from '@/utils/dates'
import { paiseToDecimalString, toPaise } from '@/utils/money'

/**
 * Pure rules behind the expense screens. Who may do what mirrors the RPCs in
 * migration 20261217150000 (and roles-and-routes): the UI hides what the
 * server would refuse, the server still decides.
 */

const MANAGERS = ['organizer', 'admin']
const READ_ONLY_EVENTS = ['cancelled', 'archived']

export const isManager = (role) => MANAGERS.includes(role)

/** me: the membership from RequireEventMember ({ id, role, event }). */
export function expensePermissions(me, expense) {
  const none = { edit: false, approve: false, reject: false, void: false, receipts: false }
  if (!me || !expense) return none
  if (READ_ONLY_EVENTS.includes(me.event?.status)) return none
  if (expense.status === 'voided') return none
  const manager = isManager(me.role)
  const mine = expense.submitted_by === me.id
  const review = manager && !mine && expense.status === 'pending'
  return {
    edit: manager || (mine && ['pending', 'rejected'].includes(expense.status)),
    approve: review,
    reject: review,
    void: me.role === 'organizer',
    receipts: manager || mine,
  }
}

export const canAddExpenses = (me) => Boolean(me) && !READ_ONLY_EVENTS.includes(me.event?.status)

/** Members who can go on a new expense, plus anyone already on the one being edited. */
export function expenseCandidates(roster, expense = null) {
  const onExpense = new Set([
    ...(expense?.payments ?? []).map((p) => p.member_id),
    ...(expense?.splits ?? []).map((s) => s.member_id),
  ])
  return (roster ?? []).filter((m) => ['invited', 'active'].includes(m.status) || onExpense.has(m.id))
}

const amountText = (value) =>
  value === null || value === undefined || value === '' ? '' : paiseToDecimalString(toPaise(value))

/** A payment row's payer id: the member, or FUND_PAYER_ID for the event fund. */
export const payerKey = (payment) => (payment.source === 'fund' ? FUND_PAYER_ID : payment.member_id)

/** "Event fund" or the member's name. */
export const payerName = (payment, nameOf) => (payment.source === 'fund' ? 'Event fund' : nameOf(payment.member_id))

/** The weight a person starts with; someone free still needs one if they are chosen by hand. */
const usualWeight = (member) => String(memberWeight(member) || 1)

const payerRowsFor = (candidates, withFund, amountOf = () => '') => [
  ...(withFund ? [{ memberId: FUND_PAYER_ID, amount: amountOf(FUND_PAYER_ID) }] : []),
  ...candidates.map((m) => ({ memberId: m.id, amount: amountOf(m.id) })),
]

/**
 * Form defaults for a new expense: you paid, everyone shares equally. With
 * children it becomes a weighted split at their rates; free ones are left out.
 * fund: the event has an event fund, so it can be chosen as the payer.
 */
export function newExpenseForm(me, candidates, { fund = false } = {}) {
  const paying = candidates.filter((m) => memberWeight(m) > 0)
  const sharing = new Set((paying.length ? paying : candidates).map((m) => m.id))
  return {
    title: '',
    amount: '',
    categoryId: '',
    expenseDate: todayISO(),
    description: '',
    notes: '',
    payerMode: 'single',
    payerId: candidates.some((m) => m.id === me.id) ? me.id : (candidates[0]?.id ?? ''),
    payerRows: payerRowsFor(candidates, fund),
    splitType: paying.some((m) => memberWeight(m) !== 1) ? 'weighted' : 'equal',
    shareRows: candidates.map((m) => ({
      memberId: m.id,
      name: m.display_name,
      selected: sharing.has(m.id),
      amount: '',
      percent: '',
      weight: usualWeight(m),
    })),
  }
}

/** Form values for editing an existing expense. */
export function expenseToForm(expense, candidates, { fund = false } = {}) {
  const paid = new Map(expense.payments.map((p) => [payerKey(p), p.amount]))
  const withFund = fund || paid.has(FUND_PAYER_ID)
  const shared = new Map(expense.splits.map((s) => [s.member_id, s]))
  const splitType = expense.splits[0]?.split_type ?? 'equal'
  const single = expense.payments.length === 1 && amountText(expense.payments[0].amount) === amountText(expense.amount)
  return {
    title: expense.title,
    amount: amountText(expense.amount),
    categoryId: expense.category_id,
    expenseDate: expense.expense_date,
    description: expense.description ?? '',
    notes: expense.notes ?? '',
    payerMode: single ? (expense.payments[0].source === 'fund' ? 'fund' : 'single') : 'multiple',
    payerId: single && expense.payments[0].source !== 'fund' ? expense.payments[0].member_id : '',
    payerRows: payerRowsFor(candidates, withFund, (id) => (paid.has(id) ? amountText(paid.get(id)) : '')),
    splitType,
    shareRows: candidates.map((m) => {
      const split = shared.get(m.id)
      return {
        memberId: m.id,
        name: m.display_name,
        selected: Boolean(split),
        amount: split ? amountText(split.share_amount) : '',
        percent: split?.percentage != null ? String(Number(split.percentage)) : '',
        weight: split?.weight != null ? String(Number(split.weight)) : usualWeight(m),
      }
    }),
  }
}

/** "Asha", "Asha and Ravi", "Asha + 2 more". */
export function payerLabel(expense, nameOf) {
  const names = (expense.payments ?? [])
    .slice()
    .sort((a, b) => toPaise(b.amount) - toPaise(a.amount))
    .map((p) => payerName(p, nameOf))
  if (names.length <= 1) return names[0] ?? '—'
  if (names.length === 2) return `${names[0]} and ${names[1]}`
  return `${names[0]} + ${names.length - 1} more`
}

/**
 * Where an expense's money came from (mobile-first spec §9): 'fund' (the
 * event fund paid all of it), 'personal' (participants paid from their own
 * money) or 'mixed' (the fund paid part, people the rest).
 */
export function paymentSource(expense) {
  const payments = expense.payments ?? []
  const fromFund = payments.filter((p) => p.source === 'fund').length
  if (fromFund === 0) return 'personal'
  return fromFund === payments.length ? 'fund' : 'mixed'
}

export const PAYMENT_SOURCE_OPTIONS = [
  { value: 'fund', label: 'Event Fund' },
  { value: 'personal', label: 'Personal payment' },
  { value: 'mixed', label: 'Fund and personal' },
]

/** The card's "Paid through: Event Fund" / "Paid by Ajith" line. */
export function paidThroughLabel(expense, nameOf) {
  const source = paymentSource(expense)
  if (source === 'fund') return 'Paid through: Event Fund'
  if (source === 'personal') return `Paid by ${payerLabel(expense, nameOf)}`
  const people = (expense.payments ?? []).filter((p) => p.source !== 'fund')
  return `Paid through: Event Fund and ${payerLabel({ payments: people }, nameOf)}`
}

export const EXPENSE_FILTER_DEFAULTS = {
  query: '',
  categoryId: '',
  source: '',
  status: '',
  from: '',
  to: '',
  mine: false,
}

export function filterExpenses(expenses, filters, { meId, nameOf = () => '' } = {}) {
  const query = filters.query.trim().toLowerCase()
  return (expenses ?? []).filter((e) => {
    if (filters.categoryId && e.category_id !== filters.categoryId) return false
    if (filters.source && paymentSource(e) !== filters.source) return false
    if (filters.status === 'review' ? e.status !== 'pending' : filters.status && e.status !== filters.status)
      return false
    if (filters.from && e.expense_date < filters.from) return false
    if (filters.to && e.expense_date > filters.to) return false
    if (
      filters.mine &&
      !(
        e.submitted_by === meId ||
        e.payments.some((p) => p.member_id === meId) ||
        e.splits.some((s) => s.member_id === meId)
      )
    ) {
      return false
    }
    if (!query) return true
    const haystack = [e.title, e.description, e.notes, e.category?.name, ...e.payments.map((p) => payerName(p, nameOf))]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(query)
  })
}

/**
 * Totals for the list header (approved expenses): all of them, the part the
 * event fund paid and the part people paid personally (a mixed expense counts
 * in both, by its payment rows, so fund + personal = total). Pending ones are
 * counted apart; voided and rejected expenses don't count.
 */
export function expenseTotals(expenses) {
  let approvedPaise = 0
  let fundPaise = 0
  let personalPaise = 0
  let pendingPaise = 0
  let pendingCount = 0
  for (const e of expenses ?? []) {
    if (e.status === 'approved') {
      approvedPaise += toPaise(e.amount)
      for (const p of e.payments ?? []) {
        if (p.source === 'fund') fundPaise += toPaise(p.amount)
        else personalPaise += toPaise(p.amount)
      }
    }
    if (e.status === 'pending') {
      pendingPaise += toPaise(e.amount)
      pendingCount += 1
    }
  }
  return { approvedPaise, fundPaise, personalPaise, pendingPaise, pendingCount }
}

/** Your own share of an expense in paise, or null if you're not in it. */
export function myShare(expense, meId) {
  const split = expense.splits?.find((s) => s.member_id === meId)
  return split ? toPaise(split.share_amount) : null
}

export const SPLIT_TYPE_LABELS = {
  equal: 'Split equally',
  custom: 'Custom amounts',
  percentage: 'By percentage',
  weighted: 'By weight',
}

/**
 * Whether weights are exactly "an adult 1, a child their rate", with at least
 * one child paying less. rows: [{ member_id, weight }] of the people sharing.
 */
export function followsChildRates(rows, roster) {
  const members = new Map((roster ?? []).map((m) => [m.id, m]))
  return (
    rows.some((row) => Number(row.weight) !== 1) &&
    rows.every((row) => Number(row.weight) === memberWeight(members.get(row.member_id)))
  )
}

/** How a saved expense is split, in words. */
export function splitLabel(expense, roster) {
  const type = expense.splits?.[0]?.split_type ?? 'equal'
  if (type === 'weighted' && followsChildRates(expense.splits, roster)) return 'Equally, children at their rate'
  return SPLIT_TYPE_LABELS[type]
}

/** Who shares the expense in the form, and how, in one line. */
export function sharedByText({ splitType, shareRows }, roster) {
  const rows = shareRows.filter((row) => row.selected)
  const people = (n) => `${n} ${n === 1 ? 'person' : 'people'}`
  const members = new Map((roster ?? []).map((m) => [m.id, m]))
  const free = shareRows.filter((row) => !row.selected && memberWeight(members.get(row.memberId)) === 0).length
  const everyone = rows.length + free === shareRows.length
  const all = `(${people(rows.length)}${free ? `, ${free === 1 ? '1 child' : `${free} children`} free` : ''})`
  const some = `by ${rows.length} of ${shareRows.length} people`
  if (splitType === 'equal') return everyone ? `Everyone shares it equally ${all}` : `Shared equally ${some}`
  const weights = rows.map((row) => ({ member_id: row.memberId, weight: row.weight }))
  if (splitType === 'weighted' && followsChildRates(weights, roster)) {
    return everyone ? `Everyone shares it, children at their rate ${all}` : `Shared ${some}, children at their rate`
  }
  return `${SPLIT_TYPE_LABELS[splitType]} between ${people(rows.length)}`
}

/** The expense's own timeline, newest first: added, edits, reviews, voided. */
export function expenseHistory(expense, nameOf) {
  const items = [
    ...(expense.revisions ?? []).map((r) => ({
      key: `rev-${r.id}`,
      at: r.created_at,
      text: r.revision_number === 1 ? `Added by ${nameOf(r.changed_by)}` : `Edited by ${nameOf(r.changed_by)}`,
    })),
    ...(expense.approvals ?? []).map((a) => ({
      key: `review-${a.id}`,
      at: a.reviewed_at,
      text: `${a.decision === 'approved' ? 'Approved' : 'Rejected'} by ${nameOf(a.reviewer_id)}`,
      comment: a.comments,
    })),
  ]
  if (expense.status === 'voided')
    items.push({ key: 'voided', at: expense.updated_at, text: 'Voided by the organizer' })
  if (!items.length)
    items.push({ key: 'created', at: expense.created_at, text: `Added by ${nameOf(expense.submitted_by)}` })
  return items.sort((a, b) => b.at.localeCompare(a.at))
}
