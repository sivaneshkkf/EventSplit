import { ROLE_LABELS } from '@/config/constants'
import {
  COLLECTION_STATUS,
  collectionStatus,
  fundReport,
  LEDGER_LABELS,
  memberStatements,
  remainingPaise,
} from '@/features/collection/collectionRules'
import { payerLabel } from '@/features/expense-management/expenseRules'
import { PAYMENT_METHOD_LABELS } from '@/features/settlement-management/settlementRules'
import { formatDate, formatDateRange } from '@/utils/dates'
import { toPaise } from '@/utils/money'

/**
 * The report as plain rows for the PDF and Excel exports, so both files hold
 * exactly the same content. Amounts stay in paise; each exporter formats them.
 * ctx: { event, roster, nameOf, generatedAt, collection, ledger, balances }
 * (collection/ledger only when the event has an initial collection).
 */

const label = (status) => {
  const text = String(status ?? '').replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
const balanceWord = (paise) => (paise > 0 ? 'Gets back' : paise < 0 ? 'Owes' : 'Settled')

function collectionRows({ collection, ledger, balances }) {
  if (!collection?.settings) return {}
  const fund = fundReport(collection.fund)
  return {
    collection: collection.members.map((m) => ({
      name: m.name,
      expectedPaise: m.expectedPaise,
      receivedPaise: m.receivedPaise,
      pendingPaise: remainingPaise(m),
      status: COLLECTION_STATUS[collectionStatus(m)].label,
      payments: m.paymentCount,
      lastPayment: m.lastPaymentDate ? (formatDate(m.lastPaymentDate) ?? m.lastPaymentDate) : '—',
    })),
    fund: fund ? fund.rows.map(([item, paise]) => ({ item, paise })) : [],
    ledger: (ledger ?? []).map((t) => ({
      date: formatDate(t.transaction_date) ?? t.transaction_date,
      type: LEDGER_LABELS[t.transaction_type] ?? t.transaction_type,
      description: t.description,
      inPaise: t.direction === 'in' ? t.amountPaise : 0,
      outPaise: t.direction === 'out' ? t.amountPaise : 0,
      balancePaise: t.balancePaise,
    })),
    statements: memberStatements(collection, balances),
  }
}

export function reportRows(
  report,
  { event, roster = [], nameOf, generatedAt = new Date(), collection = null, ledger = null, balances = null },
) {
  const s = report.summary
  return {
    ...collectionRows({ collection, ledger, balances }),
    title: event.name,
    details: [
      ['Dates', formatDateRange(event.start_date, event.end_date) ?? '—'],
      event.location && ['Location', event.location],
      ['Currency', event.currency],
      ['Status', label(event.status)],
      ['Generated', new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(generatedAt)],
    ].filter(Boolean),
    participants: roster
      .filter((m) => m.status !== 'removed')
      .map((m) => ({
        name: m.is_child ? `${m.display_name} (child)` : m.display_name,
        role: ROLE_LABELS[m.role] ?? m.role,
        status: m.status === 'invited' ? 'Not joined yet' : label(m.status),
      })),
    summary: [
      ['Total expenses', s.totalPaise, 'money'],
      ['Participants', s.participantCount, 'count'],
      ['Approved expenses', s.expenseCount, 'count'],
      ['Waiting for approval', s.pendingExpenseCount, 'count'],
      ['Average expense', s.averagePaise, 'money'],
      ['Amount paid', s.paidPaise, 'money'],
      ['Amount shared', s.sharedPaise, 'money'],
      ['Outstanding balances', s.outstandingPaise, 'money'],
      ['Total settled', s.settledPaise, 'money'],
      ['Payments waiting for confirmation', report.settlement.pendingPaise, 'money'],
    ],
    categories: report.categories.map((c) => ({
      name: c.name,
      count: c.count,
      amountPaise: c.amountPaise,
      percent: Math.round(c.percent * 10) / 10,
    })),
    members: report.members.map((b) => ({
      name: b.name,
      paidPaise: b.paidPaise,
      sharePaise: b.sharePaise,
      sentPaise: b.sentPaise,
      receivedPaise: b.receivedPaise,
      netPaise: b.netPaise,
      word: balanceWord(b.netPaise),
    })),
    expenses: report.history.map((e) => ({
      date: formatDate(e.expense_date) ?? e.expense_date,
      title: e.title,
      category: e.category?.name ?? '—',
      paidBy: payerLabel(e, nameOf),
      amountPaise: toPaise(e.amount),
      status: label(e.status),
    })),
    settlements: report.settlement.history.map((p) => ({
      date: formatDate((p.paid_at ?? p.created_at ?? '').slice(0, 10)) ?? '—',
      from: nameOf(p.from_member_id),
      to: nameOf(p.to_member_id),
      method: PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method,
      reference: p.reference_number ?? '',
      amountPaise: toPaise(p.amount),
      status: label(p.status),
    })),
  }
}
