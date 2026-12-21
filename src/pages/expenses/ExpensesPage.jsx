import { CloudOff, PiggyBank, Plus, Receipt, User } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ButtonLink } from '@/components/common/Button'
import { StatCard } from '@/components/cards/StatCard'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { Skeleton } from '@/components/feedback/Skeleton'
import { SearchField } from '@/components/forms/SearchField'
import { SelectField } from '@/components/forms/SelectField'
import { SwitchField } from '@/components/forms/SwitchField'
import { TextField } from '@/components/forms/TextField'
import { Button } from '@/components/common/Button'
import { useEventMembership } from '@/context/eventMembershipContext'
import { ExpenseRow } from '@/features/expense-management/ExpenseRow'
import {
  canAddExpenses,
  EXPENSE_FILTER_DEFAULTS,
  expenseTotals,
  filterExpenses,
  isManager,
  PAYMENT_SOURCE_OPTIONS,
} from '@/features/expense-management/expenseRules'
import { OfflineExpenseDrafts } from '@/features/offline/OfflineExpenseDrafts'
import { useCategories, useExpenses } from '@/hooks/useExpenses'
import { useExpenseDrafts } from '@/hooks/useOfflineExpenses'
import { useRoster } from '@/hooks/useMembers'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatMoney } from '@/utils/money'

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'voided', label: 'Voided' },
]

function ListSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">Loading expenses</span>
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  )
}

/**
 * Expenses (mobile-first spec §9–§10): total, event-fund and personal totals
 * at the top; search; filters for category, payment source, date and status;
 * and every expense as its own card ("Paid through: Event Fund" or who paid).
 * Cards, never a wide table, so it reads on a phone.
 */
export default function ExpensesPage() {
  const membership = useEventMembership()
  const { event } = membership
  usePageTitle(`Expenses · ${event.name}`)
  const [searchParams] = useSearchParams()
  const expenses = useExpenses(event.id)
  const roster = useRoster(event.id)
  const categories = useCategories()
  const drafts = useExpenseDrafts(event.id, expenses.data ? expenses.data.map((e) => e.id) : null)
  const [filters, setFilters] = useState(() => ({
    ...EXPENSE_FILTER_DEFAULTS,
    status: STATUS_OPTIONS.some((o) => o.value === searchParams.get('status')) ? searchParams.get('status') : '',
  }))
  const set = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }))

  const names = new Map((roster.data ?? []).map((m) => [m.id, m.display_name]))
  const nameOf = (memberId) => names.get(memberId) ?? 'Someone'
  const visible = filterExpenses(expenses.data, filters, { meId: membership.id, nameOf })
  const totals = expenseTotals(expenses.data)
  const filtered = JSON.stringify(filters) !== JSON.stringify(EXPENSE_FILTER_DEFAULTS)
  const usedCategories = (categories.data ?? []).filter((c) =>
    (expenses.data ?? []).some((e) => e.category_id === c.id),
  )
  const money = (paise) => formatMoney(paise, event.currency)
  const canAdd = canAddExpenses(membership)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {expenses.data && (
            <p className="text-sm text-ink-muted">
              {expenses.data.length} {expenses.data.length === 1 ? 'expense' : 'expenses'}
            </p>
          )}
        </div>
        {canAdd && (
          <ButtonLink to={`/events/${event.id}/expenses/create`} icon={Plus}>
            Add expense
          </ButtonLink>
        )}
      </div>

      <section aria-label="Expense totals" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard
          label="Total expenses"
          icon={Receipt}
          loading={expenses.isPending}
          value={money(totals.approvedPaise)}
          hint="Approved expenses"
          className="col-span-2 lg:col-span-1"
        />
        <StatCard
          label="Event fund"
          icon={PiggyBank}
          loading={expenses.isPending}
          value={money(totals.fundPaise)}
          hint="Paid from the collection"
        />
        <StatCard
          label="Personal payments"
          icon={User}
          loading={expenses.isPending}
          value={money(totals.personalPaise)}
          hint="Paid by participants"
        />
      </section>

      {totals.pendingCount > 0 && (
        <p className="rounded-lg border border-pending/30 bg-pending/5 px-3 py-2 text-sm text-ink" role="status">
          <span className="font-medium">Waiting for approval:</span> {totals.pendingCount}{' '}
          {totals.pendingCount === 1 ? 'expense' : 'expenses'} ({money(totals.pendingPaise)})
          {isManager(membership.role) ? ' to review' : ''}. They count once approved.
        </p>
      )}

      <OfflineExpenseDrafts
        drafts={drafts.drafts}
        currency={event.currency}
        onRetry={drafts.retry}
        onDiscard={drafts.discard}
        onResolve={drafts.resolve}
      />

      {expenses.isPending && expenses.fetchStatus === 'paused' ? (
        <EmptyState
          icon={CloudOff}
          title="Not available offline yet"
          description="This list hasn’t been opened on this device before. It loads when you’re back online. You can still add an expense."
        />
      ) : expenses.isPending ? (
        <ListSkeleton />
      ) : expenses.isError ? (
        <ErrorMessage
          title="Couldn't load expenses"
          error={expenses.error}
          onRetry={() => expenses.refetch()}
          retrying={expenses.isFetching}
        />
      ) : expenses.data.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No expenses recorded yet"
          description="Add what was spent and whether it came from the event fund or someone's own pocket."
          action={
            canAdd && (
              <ButtonLink to={`/events/${event.id}/expenses/create`} icon={Plus}>
                Add expense
              </ButtonLink>
            )
          }
        />
      ) : (
        <>
          <div className="space-y-3 rounded-xl border border-line bg-card p-3 sm:p-4">
            <SearchField
              value={filters.query}
              onChange={set('query')}
              label="Search expenses"
              placeholder="Search by title, note or payer…"
            />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <SelectField
                label="Category"
                placeholder="All categories"
                options={usedCategories.map((c) => ({ value: c.id, label: c.name }))}
                value={filters.categoryId}
                onChange={(e) => set('categoryId')(e.target.value)}
              />
              <SelectField
                label="Payment source"
                placeholder="Any source"
                options={PAYMENT_SOURCE_OPTIONS}
                value={filters.source}
                onChange={(e) => set('source')(e.target.value)}
              />
              <SelectField
                label="Status"
                placeholder="All statuses"
                options={STATUS_OPTIONS}
                value={filters.status}
                onChange={(e) => set('status')(e.target.value)}
              />
              <TextField label="From" type="date" value={filters.from} onChange={(e) => set('from')(e.target.value)} />
              <TextField label="To" type="date" value={filters.to} onChange={(e) => set('to')(e.target.value)} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SwitchField
                label="Only expenses I'm in"
                checked={filters.mine}
                onChange={(e) => set('mine')(e.target.checked)}
              />
              {filtered && (
                <Button variant="ghost" size="sm" onClick={() => setFilters(EXPENSE_FILTER_DEFAULTS)}>
                  Clear filters
                </Button>
              )}
            </div>
          </div>

          {visible.length ? (
            <ul className="space-y-3" aria-label="Expenses">
              {visible.map((expense) => (
                <ExpenseRow
                  key={expense.id}
                  expense={expense}
                  currency={event.currency}
                  meId={membership.id}
                  nameOf={nameOf}
                  to={`/events/${event.id}/expenses/${expense.id}`}
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">No expenses match these filters.</p>
          )}
        </>
      )}
    </div>
  )
}
