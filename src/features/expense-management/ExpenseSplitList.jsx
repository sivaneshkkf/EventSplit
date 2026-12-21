import { Receipt, Scale, Split } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { StatusBadge } from '@/components/common/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { SearchField } from '@/components/forms/SearchField'
import { DataTable } from '@/components/tables/DataTable'
import { useCollection } from '@/hooks/useCollection'
import { useExpenses } from '@/hooks/useExpenses'
import { useRoster } from '@/hooks/useMembers'
import { formatDate } from '@/utils/dates'
import { formatMoney, toPaise } from '@/utils/money'
import { CategoryIcon } from './CategoryIcon'
import { expenseCandidates, expensePermissions, myShare, SPLIT_TYPE_LABELS } from './expenseRules'
import { SplitExpenseModal } from './SplitExpenseModal'

const PREVIEW = 8

/**
 * Split Management: every expense with how it's split, and "Change split"
 * for the expenses you may edit. `?expense=<id>` (from the expense form or
 * details) opens that expense's split straight away.
 */
export function ExpenseSplitList({ membership }) {
  const { event } = membership
  const expenses = useExpenses(event.id)
  const roster = useRoster(event.id)
  const collection = useCollection(event.id)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const money = (paise) => formatMoney(paise, event.currency)

  const rows = useMemo(() => (expenses.data ?? []).filter((e) => e.status !== 'voided'), [expenses.data])
  const editingId = params.get('expense')
  const editing = editingId ? rows.find((e) => e.id === editingId) : null
  const canEditSplit = (e) => expensePermissions(membership, e).edit

  function open(id) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('expense', id)
        return next
      },
      { replace: true },
    )
  }
  function close() {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('expense')
        return next
      },
      { replace: true },
    )
  }

  const needle = query.trim().toLowerCase()
  const matches = needle
    ? rows.filter((e) => [e.title, e.category?.name].filter(Boolean).some((t) => t.toLowerCase().includes(needle)))
    : rows
  const visible = showAll || needle ? matches : matches.slice(0, PREVIEW)

  let body
  if (expenses.isPending || roster.isPending) body = <SkeletonBlock lines={4} label="Loading expenses" />
  else if (expenses.isError || roster.isError)
    body = (
      <ErrorMessage
        title="Couldn't load the expenses"
        error={expenses.error ?? roster.error}
        onRetry={() => Promise.all([expenses.refetch(), roster.refetch()])}
        retrying={expenses.isFetching || roster.isFetching}
      />
    )
  else if (!rows.length)
    body = (
      <EmptyState
        icon={Receipt}
        title="No expenses to split yet"
        description="New expenses are shared equally by everyone. Change who shares one, and how, here."
        className="py-6"
      />
    )
  else
    body = (
      <>
        {rows.length > PREVIEW && (
          <SearchField
            value={query}
            onChange={setQuery}
            label="Search expenses"
            placeholder="Search expenses…"
            className="mb-3"
          />
        )}
        {matches.length === 0 ? (
          <p className="text-sm text-ink-muted">No expenses match.</p>
        ) : (
          <DataTable
            caption="Expense splits"
            rows={visible}
            empty={null}
            columns={[
              {
                key: 'expense',
                header: 'Expense',
                render: (e) => {
                  const type = e.splits?.[0]?.split_type ?? 'equal'
                  const people = e.splits?.length ?? 0
                  const mine = myShare(e, membership.id)
                  return (
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="hidden shrink-0 @sm:block">
                        <CategoryIcon icon={e.category?.icon} />
                      </span>
                      <div className="min-w-0">
                        <Link
                          to={`/events/${event.id}/expenses/${e.id}`}
                          className="font-medium break-words text-ink hover:underline"
                        >
                          {e.title}
                        </Link>
                        <p className="text-xs text-ink-muted @lg:hidden">
                          {formatDate(e.expense_date)} · {SPLIT_TYPE_LABELS[type]} · {people}{' '}
                          {people === 1 ? 'person' : 'people'}
                          {mine !== null && ` · your share ${money(mine)}`}
                        </p>
                        {e.status !== 'approved' && (
                          <p className="mt-1">
                            <StatusBadge kind="expense" status={e.status} />
                          </p>
                        )}
                      </div>
                    </div>
                  )
                },
              },
              {
                key: 'date',
                header: 'Date',
                hideBelow: 'md',
                className: 'whitespace-nowrap',
                render: (e) => formatDate(e.expense_date),
              },
              {
                key: 'split',
                header: 'Split',
                hideBelow: 'md',
                render: (e) => SPLIT_TYPE_LABELS[e.splits?.[0]?.split_type ?? 'equal'],
              },
              {
                key: 'people',
                header: 'People',
                align: 'right',
                hideBelow: 'lg',
                render: (e) => e.splits?.length ?? 0,
              },
              {
                key: 'share',
                header: 'Your share',
                align: 'right',
                hideBelow: 'lg',
                render: (e) => {
                  const mine = myShare(e, membership.id)
                  return mine === null ? '—' : money(mine)
                },
              },
              { key: 'amount', header: 'Amount', align: 'right', render: (e) => money(toPaise(e.amount)) },
              {
                key: 'action',
                header: <span className="sr-only">Action</span>,
                align: 'right',
                className: 'w-px',
                render: (e) =>
                  canEditSplit(e) ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={Scale}
                      onClick={() => open(e.id)}
                      aria-label={`Change split of ${e.title}`}
                      className="px-2.5 @sm:px-3"
                    >
                      <span className="hidden @sm:inline">Change split</span>
                    </Button>
                  ) : null,
              },
            ]}
          />
        )}
        {!needle && matches.length > PREVIEW && (
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Show fewer' : `Show all ${matches.length}`}
          </Button>
        )}
      </>
    )

  return (
    <Card>
      <CardHeader
        icon={Split}
        title="Expense splits"
        description="Who shares each expense, and how. New expenses are shared equally by everyone until you change them."
      />
      {body}
      {editing &&
        roster.data &&
        !(collection.isPending && collection.fetchStatus !== 'paused') &&
        canEditSplit(editing) && (
          <SplitExpenseModal
            key={`${editing.id}:${editing.version}`}
            expense={editing}
            membership={membership}
            candidates={expenseCandidates(roster.data, editing)}
            fund={collection.data?.fund ?? null}
            onClose={close}
          />
        )}
      {editingId && expenses.isSuccess && editing && !canEditSplit(editing) && (
        <p role="alert" className="mt-3 text-sm text-pay">
          You can’t change the split of “{editing.title}”. Only the organizer or an admin can, or you while it’s your
          own pending or rejected expense.
        </p>
      )}
    </Card>
  )
}
