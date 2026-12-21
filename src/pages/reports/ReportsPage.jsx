import {
  BarChart3,
  ChartColumnBig,
  CircleCheck,
  Clock,
  FileChartColumn,
  FileSpreadsheet,
  FileText,
  HandCoins,
  PiggyBank,
  Printer,
  Receipt,
  Scale,
  Users,
  Wallet,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { StatCard } from '@/components/cards/StatCard'
import { Button, ButtonLink } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { StatusBadge } from '@/components/common/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { DataTable } from '@/components/tables/DataTable'
import { useEventMembership } from '@/context/eventMembershipContext'
import { collectionSummary, fundReport, memberStatements } from '@/features/collection/collectionRules'
import { payerLabel } from '@/features/expense-management/expenseRules'
import { CategoryBars } from '@/features/reports/CategoryBars'
import { buildEventReport } from '@/features/reports/reportRules'
import { BalanceAmount } from '@/features/settlement-management/BalanceAmount'
import { PAYMENT_METHOD_LABELS } from '@/features/settlement-management/settlementRules'
import { useCollection, useFundLedger } from '@/hooks/useCollection'
import { useExpenses } from '@/hooks/useExpenses'
import { useRoster } from '@/hooks/useMembers'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useBalances, useSettlements } from '@/hooks/useSettlements'
import { formatDate } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { formatAmount, formatMoney } from '@/utils/money'

/**
 * Event report (spec §10): summary, spending by category, member-wise
 * balances, every expense in date order, and the payments. Built in the
 * browser from data the member can already read, with the same rules as the
 * balances (approved expenses, confirmed payments). Export as PDF or Excel,
 * or print.
 */
export default function ReportsPage() {
  const { event } = useEventMembership()
  usePageTitle(`Report · ${event.name}`)
  const expenses = useExpenses(event.id)
  const balances = useBalances(event.id)
  const settlements = useSettlements(event.id)
  const roster = useRoster(event.id)
  const collection = useCollection(event.id)
  const hasFund = Boolean(collection.data?.fund)
  const ledger = useFundLedger(event.id, { enabled: hasFund })
  const [exporting, setExporting] = useState(null)

  const queries = [expenses, balances, settlements, roster, collection, ...(hasFund ? [ledger] : [])]
  const failed = queries.find((q) => q.isError)
  const loading = queries.some((q) => q.isPending)
  const names = new Map((roster.data ?? []).map((m) => [m.id, m.display_name]))
  const nameOf = (id) => names.get(id) ?? 'Someone'
  const money = (paise) => formatMoney(paise, event.currency)

  if (failed) {
    return (
      <ErrorMessage
        title="Couldn't load the report"
        error={failed.error}
        onRetry={() => queries.filter((q) => q.isError).forEach((q) => q.refetch())}
        retrying={queries.some((q) => q.isFetching)}
      />
    )
  }
  if (loading) {
    return (
      <Card>
        <SkeletonBlock lines={8} label="Loading the report" />
      </Card>
    )
  }

  const report = buildEventReport({
    expenses: expenses.data,
    balances: balances.data,
    settlements: settlements.data,
    roster: roster.data,
  })
  const s = report.summary

  async function runExport(kind) {
    setExporting(kind)
    try {
      const { exportReport } = await import('@/features/reports/exportReport')
      await exportReport(kind, report, {
        event,
        roster: roster.data,
        nameOf,
        collection: collection.data,
        ledger: ledger.data,
        balances: balances.data,
      })
      toast.success(kind === 'pdf' ? 'PDF downloaded.' : 'Excel file downloaded.')
    } catch (error) {
      toast.error(getErrorMessage(error, 'Couldn’t create the file. Please try again.'))
    } finally {
      setExporting(null)
    }
  }

  const settings = collection.data.settings
  const fundRows = fundReport(collection.data.fund)
  const collected = settings ? collectionSummary(collection.data.members) : null
  const statements = settings ? memberStatements(collection.data, balances.data) : []

  if (!expenses.data.length && !settings) {
    return (
      <EmptyState
        icon={BarChart3}
        title="Nothing to report yet"
        description="The report fills in as expenses are added and approved."
        action={<ButtonLink to={`/events/${event.id}/expenses/create`}>Add expense</ButtonLink>}
      />
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold tracking-tight text-ink">
            <FileChartColumn className="size-5 shrink-0 text-storm-gray" aria-hidden="true" />
            Report
          </h2>
          <p className="text-sm text-ink-muted">Approved expenses and confirmed payments.</p>
        </div>
        <div className="flex flex-wrap gap-2" data-print="hide">
          <Button variant="secondary" icon={Printer} onClick={() => window.print()} disabled={Boolean(exporting)}>
            Print
          </Button>
          <Button
            variant="secondary"
            icon={FileSpreadsheet}
            loading={exporting === 'excel'}
            disabled={Boolean(exporting)}
            onClick={() => runExport('excel')}
          >
            Excel
          </Button>
          <Button
            icon={FileText}
            loading={exporting === 'pdf'}
            disabled={Boolean(exporting)}
            onClick={() => runExport('pdf')}
          >
            PDF
          </Button>
        </div>
      </div>

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total expenses"
          icon={Wallet}
          value={money(s.totalPaise)}
          hint={`${s.expenseCount} approved`}
        />
        <StatCard label="Participants" icon={Users} value={s.participantCount} hint="Joined or invited" />
        <StatCard
          label="Average expense"
          icon={Receipt}
          value={money(s.averagePaise)}
          hint={s.pendingExpenseCount ? `${s.pendingExpenseCount} waiting for approval` : 'Per approved expense'}
        />
        <StatCard
          label="Amount paid"
          icon={HandCoins}
          value={money(s.paidPaise)}
          hint={`Shared: ${money(s.sharedPaise)}`}
        />
        <StatCard
          label="Outstanding"
          icon={Scale}
          tone={s.outstandingPaise ? 'pay' : 'default'}
          value={money(s.outstandingPaise)}
          hint={s.outstandingPaise ? 'Still to be paid back' : 'Everyone is settled'}
        />
        <StatCard
          label="Total settled"
          icon={CircleCheck}
          value={money(s.settledPaise)}
          hint={`${report.settlement.confirmedCount} confirmed payments`}
        />
        <StatCard
          label="Waiting for confirmation"
          icon={Clock}
          tone={report.settlement.pendingCount ? 'pending' : 'default'}
          value={money(report.settlement.pendingPaise)}
          hint={`${report.settlement.pendingCount} ${report.settlement.pendingCount === 1 ? 'payment' : 'payments'}`}
        />
        <StatCard
          label="Transactions"
          icon={BarChart3}
          value={s.expenseCount + report.settlement.confirmedCount}
          hint="Expenses and confirmed payments"
        />
      </section>

      <Card>
        <CardHeader icon={ChartColumnBig} title="Spending by category" description="Approved expenses." />
        {report.categories.length ? (
          <CategoryBars
            currency={event.currency}
            rows={report.categories.map((c) => ({
              key: c.categoryId,
              name: c.name,
              icon: c.icon,
              amountPaise: c.amountPaise,
            }))}
          />
        ) : (
          <p className="text-sm text-ink-muted">No approved expenses yet.</p>
        )}
      </Card>

      {settings && (
        <section className="space-y-3" aria-label="Initial collection and event fund">
          <h3 className="text-base font-semibold text-ink">Initial collection and event fund</h3>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Expected collection"
              value={money(collected.expectedPaise)}
              hint={`${collected.people} participants`}
            />
            <StatCard
              label="Collected"
              tone="receive"
              value={money(collected.receivedPaise)}
              hint={`${collected.percent}% of expected`}
            />
            <StatCard
              label="Still to collect"
              tone={collected.remainingPaise ? 'pending' : 'default'}
              value={money(collected.remainingPaise)}
              hint={`${collected.unpaidCount} unpaid · ${collected.partialCount} partial`}
            />
            <StatCard
              label="Fund balance"
              value={money(fundRows?.closingPaise ?? 0)}
              hint="Collected money not yet spent or returned"
            />
          </div>
          {fundRows && (
            <Card>
              <CardHeader
                icon={PiggyBank}
                title="Fund report"
                description="Opening balance, money in and out, closing balance."
              />
              <dl className="divide-y divide-line text-sm">
                {fundRows.rows.map(([item, paise], index) => (
                  <div
                    key={item}
                    className={`flex justify-between gap-4 py-2 ${index === fundRows.rows.length - 1 ? 'font-semibold text-ink' : 'text-ink'}`}
                  >
                    <dt>{item}</dt>
                    <dd className="tabular-nums">{paise < 0 ? `−${money(-paise)}` : money(paise)}</dd>
                  </div>
                ))}
              </dl>
              {fundRows.difference !== 0 && (
                <p className="mt-2 text-sm text-pay" role="alert">
                  The parts differ from the balance by {money(Math.abs(fundRows.difference))}. Check the fund ledger.
                </p>
              )}
            </Card>
          )}
          <DataTable
            caption="Participant statements"
            rowKey={(r) => r.memberId}
            rows={statements}
            columns={[
              { key: 'name', header: 'Participant', render: (r) => r.name },
              {
                key: 'expected',
                header: 'Expected',
                align: 'right',
                hideBelow: 'xl',
                render: (r) => money(r.expectedPaise),
              },
              {
                key: 'contributed',
                header: 'Contributed',
                align: 'right',
                hideBelow: 'md',
                render: (r) => money(r.contributedPaise),
              },
              {
                key: 'returned',
                header: 'Refunded',
                align: 'right',
                hideBelow: 'xl',
                render: (r) => money(r.returnedPaise),
              },
              {
                key: 'personal',
                header: 'Paid personally',
                align: 'right',
                hideBelow: 'md',
                render: (r) => money(r.personalPaise),
              },
              { key: 'share', header: 'Share', align: 'right', hideBelow: 'sm', render: (r) => money(r.sharePaise) },
              {
                key: 'net',
                header: 'Balance',
                align: 'right',
                render: (r) => <BalanceAmount paise={r.netPaise} currency={event.currency} showLabel stacked />,
              },
            ]}
          />
        </section>
      )}

      <section className="space-y-3">
        <h3 className="text-base font-semibold text-ink">Member-wise</h3>
        <DataTable
          caption="Member-wise report"
          rowKey={(row) => row.memberId}
          rows={report.members}
          columns={[
            { key: 'name', header: 'Person', render: (r) => r.name },
            { key: 'paid', header: 'Paid', align: 'right', hideBelow: 'sm', render: (r) => money(r.paidPaise) },
            { key: 'share', header: 'Share', align: 'right', hideBelow: 'sm', render: (r) => money(r.sharePaise) },
            {
              key: 'settled',
              header: 'Paid back / received',
              align: 'right',
              hideBelow: 'md',
              render: (r) => money(r.sentPaise + r.receivedPaise),
            },
            {
              key: 'net',
              header: 'Net balance',
              align: 'right',
              render: (r) => <BalanceAmount paise={r.netPaise} currency={event.currency} showLabel stacked />,
            },
          ]}
        />
      </section>

      <section className="space-y-3">
        <h3 className="text-base font-semibold text-ink">Expense history</h3>
        <DataTable
          caption="Expense history"
          rows={report.history}
          columns={[
            {
              key: 'date',
              header: 'Date',
              hideBelow: 'sm',
              className: 'whitespace-nowrap',
              render: (e) => formatDate(e.expense_date),
            },
            {
              key: 'title',
              header: 'Expense',
              render: (e) => (
                <div className="min-w-0">
                  <p className="break-words">{e.title}</p>
                  <p className="text-xs text-ink-muted @sm:hidden">{formatDate(e.expense_date)}</p>
                </div>
              ),
            },
            { key: 'category', header: 'Category', hideBelow: 'lg', render: (e) => e.category?.name ?? '—' },
            { key: 'paidBy', header: 'Paid by', hideBelow: 'md', render: (e) => payerLabel(e, nameOf) },
            { key: 'amount', header: 'Amount', align: 'right', render: (e) => formatAmount(e.amount, event.currency) },
            {
              key: 'status',
              header: 'Status',
              hideBelow: 'sm',
              render: (e) => <StatusBadge kind="expense" status={e.status} />,
            },
          ]}
        />
      </section>

      <section className="space-y-3">
        <h3 className="text-base font-semibold text-ink">Settlements</h3>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Still owed"
            value={money(report.settlement.owedPaise)}
            tone={report.settlement.owedPaise ? 'pay' : 'default'}
          />
          <StatCard label="Received" value={money(report.settlement.receivedPaise)} hint="Confirmed payments" />
          <StatCard
            label="Pending payments"
            value={report.settlement.pendingCount}
            tone={report.settlement.pendingCount ? 'pending' : 'default'}
          />
          <StatCard label="Confirmed payments" value={report.settlement.confirmedCount} />
        </div>
        <DataTable
          caption="Settlement history"
          rows={report.settlement.history}
          empty={{ title: 'No payments recorded yet' }}
          columns={[
            {
              key: 'date',
              header: 'Date',
              hideBelow: 'md',
              className: 'whitespace-nowrap',
              render: (p) => formatDate((p.paid_at ?? p.created_at).slice(0, 10)),
            },
            { key: 'from', header: 'From', render: (p) => nameOf(p.from_member_id) },
            { key: 'to', header: 'To', render: (p) => nameOf(p.to_member_id) },
            {
              key: 'method',
              header: 'Method',
              hideBelow: 'lg',
              render: (p) => PAYMENT_METHOD_LABELS[p.payment_method],
            },
            { key: 'amount', header: 'Amount', align: 'right', render: (p) => formatAmount(p.amount, event.currency) },
            {
              key: 'status',
              header: 'Status',
              hideBelow: 'sm',
              render: (p) => <StatusBadge kind="settlement" status={p.status} />,
            },
          ]}
        />
      </section>
    </div>
  )
}
