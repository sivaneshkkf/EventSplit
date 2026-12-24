import { PAYMENT_METHODS } from '@/config/constants'
import { isManager } from '@/features/expense-management/expenseRules'
import { formatDate, formatRelative } from '@/utils/dates'
import { suggestSettlements } from '@/utils/money'

/**
 * Who may do what with balances and payments (spec §4, §9). The database
 * checks all of it again; these only decide what the screen offers.
 */

const READ_ONLY_EVENTS = ['cancelled', 'archived']
export const canRecordPayments = (me) => Boolean(me) && !READ_ONLY_EVENTS.includes(me.event?.status)

export const PAYMENT_METHOD_LABELS = Object.fromEntries(PAYMENT_METHODS.map((m) => [m.value, m.label]))

/** Balances keyed by member id. */
export const balancesById = (balances) => new Map((balances ?? []).map((b) => [b.memberId, b]))

/**
 * Net as if every payment waiting for confirmation goes through. Suggestions
 * use this, so nobody is told to pay again what they've already marked as paid.
 */
export const projectedNet = (b) => b.netPaise + b.pendingOutPaise - b.pendingInPaise

/** The event fund's id in suggestions (it is an account, not a member). */
export const FUND_ID = 'fund'

/**
 * How to settle everything still open (spec §9.1, INITIAL_COLLECTION_SPEC §11).
 * The members' balances add up to what the event fund holds, so the fund pays
 * people back first (largest credit first): those are the refund
 * recommendations. What's left is settled between members with the fewest
 * transfers. fundPaise: the fund's current balance (0 when there is no fund).
 * Returns { refunds, transfers, unbalancedPaise } (unbalancedPaise ≠ 0 means
 * the data is out of step, e.g. still loading; no transfers are suggested then).
 */
export function settlementPlan(balances, fundPaise = 0) {
  const rows = (balances ?? []).map((b) => ({ memberId: b.memberId, netPaise: projectedNet(b) }))
  const refunds = []
  let left = Math.max(0, fundPaise)
  const creditors = rows
    .filter((r) => r.netPaise > 0)
    .sort((a, b) => b.netPaise - a.netPaise || a.memberId.localeCompare(b.memberId))
  for (const creditor of creditors) {
    if (left === 0) break
    const amountPaise = Math.min(left, creditor.netPaise)
    refunds.push({ fromMemberId: FUND_ID, toMemberId: creditor.memberId, amountPaise })
    creditor.netPaise -= amountPaise
    left -= amountPaise
  }
  const unbalancedPaise = rows.reduce((sum, r) => sum + r.netPaise, 0) - left
  const transfers = unbalancedPaise === 0 && left === 0 ? suggestSettlements(rows) : []
  return { refunds, transfers, unbalancedPaise }
}

/** Member-to-member transfers only (see settlementPlan). */
export function settlementSuggestions(balances, fundPaise = 0) {
  if (!balances?.length) return []
  return settlementPlan(balances, fundPaise).transfers
}

/** Words and tone for a balance; colour is never the only signal (design system, "Money display"). */
export function balanceTone(netPaise) {
  if (netPaise > 0) return { tone: 'receive', label: 'Gets back' }
  if (netPaise < 0) return { tone: 'pay', label: 'Owes' }
  return { tone: 'muted', label: 'Settled' }
}

/**
 * The payments `me` may record. A participant records what they paid or
 * received; the organizer and admins can record between anyone.
 * Returns { fromOptions, toOptions, fixedFrom, fixedTo } as member ids
 * (debtors and creditors by confirmed balance).
 */
export function paymentParties(me, balances) {
  const debtors = (balances ?? []).filter((b) => b.netPaise < 0).map((b) => b.memberId)
  const creditors = (balances ?? []).filter((b) => b.netPaise > 0).map((b) => b.memberId)
  if (isManager(me.role)) return { fromOptions: debtors, toOptions: creditors, fixedFrom: null, fixedTo: null }
  if (debtors.includes(me.id)) return { fromOptions: [me.id], toOptions: creditors, fixedFrom: me.id, fixedTo: null }
  if (creditors.includes(me.id)) return { fromOptions: debtors, toOptions: [me.id], fixedFrom: null, fixedTo: me.id }
  return { fromOptions: [], toOptions: [], fixedFrom: null, fixedTo: null }
}

/** The most `from` can pay `to` right now (confirmed balances), or 0. */
export function maxPayment(balances, fromId, toId) {
  const byId = balancesById(balances)
  const from = byId.get(fromId)
  const to = byId.get(toId)
  if (!from || !to || fromId === toId) return 0
  return Math.max(0, Math.min(-from.netPaise, to.netPaise))
}

/** What the recorder's role makes of the payment: the wording on the button and the toast. */
export function recordMode(me, fromId, toId) {
  if (me.id === toId) return 'received'
  if (me.id === fromId) return 'paid'
  return 'other'
}

/**
 * Actions on one payment. `receiverHasAccount` comes from the balances
 * (has_account): when the receiver can't sign in, a manager reviews for them.
 */
export function settlementPermissions(me, settlement, { receiverHasAccount = true } = {}) {
  const open = settlement.status === 'pending' && canRecordPayments(me)
  const manager = isManager(me.role)
  const reviewer = me.id === settlement.to_member_id || (manager && !receiverHasAccount)
  const changer = manager || me.id === settlement.created_by || me.id === settlement.from_member_id
  return {
    confirm: open && reviewer,
    reject: open && reviewer,
    cancel: open && changer,
    addProof: open && changer && !settlement.proof_path,
  }
}

export const SETTLEMENT_FILTERS = [
  { value: '', label: 'All payments' },
  { value: 'pending', label: 'Waiting for confirmation' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Cancelled' },
]

/** { mine, status }: mine = payments I sent or received. */
export function filterSettlements(settlements, { status = '', mine = false } = {}, meId) {
  return (settlements ?? []).filter(
    (s) => (!status || s.status === status) && (!mine || s.from_member_id === meId || s.to_member_id === meId),
  )
}

/** Pending payments waiting on `me` to confirm (as receiver, or as a manager for someone without an account). */
export function awaitingMyReview(settlements, me, balances) {
  const byId = balancesById(balances)
  return (settlements ?? []).filter(
    (s) => settlementPermissions(me, s, { receiverHasAccount: byId.get(s.to_member_id)?.hasAccount ?? true }).confirm,
  )
}

// ---------------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------------

const AUDIT_ACTIONS = {
  'event.created': 'Created the event',
  'event.updated': 'Edited the event',
  'event.status_changed': 'Changed the event status',
  'members.added': 'Added people',
  'member.removed': 'Removed a member',
  'member.left': 'Left the event',
  'invitation.accepted': 'Joined with an invite link',
  'member.role_changed': 'Changed a role',
  'member.child_changed': 'Changed who is a child',
  'event.ownership_transferred': 'Handed over the event',
  'invitation.created': 'Created an invite link',
  'invitation.revoked': 'Cancelled an invite link',
  'join_link.created': 'Created the link for everyone',
  'join_link.disabled': 'Turned off the link for everyone',
  'join_request.approved': 'Let someone join',
  'join_request.rejected': 'Declined a request to join',
  'expense.created': 'Added an expense',
  'expense.updated': 'Edited an expense',
  'expense.approved': 'Approved an expense',
  'expense.rejected': 'Rejected an expense',
  'expense.voided': 'Voided an expense',
  'expense.receipt_added': 'Added a receipt',
  'expense.receipt_removed': 'Removed a receipt',
  'settlement.recorded': 'Recorded a payment',
  'settlement.confirmed': 'Confirmed a payment',
  'settlement.rejected': 'Rejected a payment',
  'settlement.cancelled': 'Cancelled a payment',
  'settlement.proof_added': 'Added proof of payment',
  'collection.enabled': 'Turned on the initial collection',
  'collection.disabled': 'Turned off the initial collection',
  'collection.settings_updated': 'Changed the collection settings',
  'collection.contribution_changed': 'Changed an expected contribution',
  'collection.closed': 'Closed the collection',
  'collection.reopened': 'Reopened the collection',
  'collection.payment_recorded': 'Recorded a contribution',
  'collection.payment_reversed': 'Reversed a contribution',
  'collection.refund_recorded': 'Refunded from the event fund',
  'collection.adjustment_recorded': 'Recorded a fund adjustment',
  'collection.receipt_added': 'Added a collection receipt',
}

/** "expense.attachment_added" → "Added a receipt"; unknown actions get a readable fallback. */
export function auditActionLabel(action) {
  if (AUDIT_ACTIONS[action]) return AUDIT_ACTIONS[action]
  const text = String(action ?? '').replaceAll(/[._]/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const HIDDEN_KEYS = new Set(['id', 'event_id', 'created_at', 'updated_at', 'idempotency_key', 'version'])

/** The fields that differ between old and new values: [{ key, before, after }]. */
export function auditChanges(oldValues, newValues) {
  const before = oldValues ?? {}
  const after = newValues ?? {}
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => !HIDDEN_KEYS.has(k))
  return keys
    .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => ({ key, before: before[key], after: after[key] }))
}

/**
 * What the organizer reviews before finalizing (mobile-first spec §12.2):
 * each check is { key, ok, label, detail }. `expenseTotals` is
 * expenseTotals(expenses); `fundPaise` is null when the event has no fund.
 * Everything must be ok before the event is marked completed.
 */
export function finalizeChecks({ balances, fundPaise = null, expenseTotals, money = String }) {
  const rows = balances ?? []
  const sharesPaise = rows.reduce((sum, b) => sum + b.sharePaise, 0)
  const waitingPaise = rows.reduce((sum, b) => sum + b.pendingOutPaise, 0)
  const unsettled = rows.filter((b) => b.netPaise !== 0)
  const { approvedPaise = 0, pendingCount = 0 } = expenseTotals ?? {}
  const checks = [
    {
      key: 'approvals',
      ok: pendingCount === 0,
      label: 'Every expense is approved or rejected',
      detail: pendingCount
        ? `${pendingCount} ${pendingCount === 1 ? 'expense waits' : 'expenses wait'} for approval`
        : null,
    },
    {
      key: 'shares',
      ok: sharesPaise === approvedPaise,
      label: 'Shares add up to the expenses',
      detail:
        sharesPaise === approvedPaise
          ? null
          : `Shares ${money(sharesPaise)} vs expenses ${money(approvedPaise)}: reload; if it stays, check the splits`,
    },
    {
      key: 'confirmations',
      ok: waitingPaise === 0,
      label: 'No payments waiting for confirmation',
      detail: waitingPaise ? `${money(waitingPaise)} marked as paid, not confirmed yet` : null,
    },
  ]
  if (fundPaise !== null) {
    checks.push({
      key: 'fund',
      ok: fundPaise === 0,
      label: 'The event fund is empty',
      detail: fundPaise ? `It still holds ${money(fundPaise)}: record the refunds` : null,
    })
  }
  checks.push({
    key: 'balances',
    ok: unsettled.length === 0,
    label: 'Everyone is settled',
    detail: unsettled.length
      ? `${unsettled.length} ${unsettled.length === 1 ? 'person has' : 'people have'} money to pay or get back`
      : null,
  })
  return { checks, ready: checks.every((c) => c.ok), sharesPaise, waitingPaise }
}

/** One line on where a payment stands: waiting, confirmed (by whom), rejected or cancelled (and why). */
export function settlementStatusNote(settlement, nameOf) {
  switch (settlement.status) {
    case 'pending':
      return `Waiting for ${nameOf(settlement.to_member_id)} to confirm`
    case 'confirmed':
      return settlement.confirmed_by && settlement.confirmed_by !== settlement.to_member_id
        ? `Confirmed by ${nameOf(settlement.confirmed_by)} ${formatRelative(settlement.confirmed_at)}`
        : `Confirmed ${formatRelative(settlement.confirmed_at)}`
    case 'rejected':
      return `Rejected by ${nameOf(settlement.confirmed_by)}${settlement.review_note ? `: “${settlement.review_note}”` : ''}`
    case 'cancelled':
      return `Cancelled${settlement.review_note ? `: “${settlement.review_note}”` : ''}`
    default:
      return null
  }
}

/** How a payment was made: method, reference, date paid and who recorded it (if not the payer). */
export function settlementDetails(settlement, nameOf) {
  return [
    PAYMENT_METHOD_LABELS[settlement.payment_method],
    settlement.reference_number && `Ref ${settlement.reference_number}`,
    settlement.paid_at && `Paid ${formatDate(settlement.paid_at.slice(0, 10))}`,
    settlement.created_by !== settlement.from_member_id && `Recorded by ${nameOf(settlement.created_by)}`,
  ].filter(Boolean)
}
