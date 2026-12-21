import { Paperclip } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { StatusBadge } from '@/components/common/StatusBadge'
import { DataTable } from '@/components/tables/DataTable'
import { cn } from '@/utils/cn'
import { formatDate } from '@/utils/dates'
import { formatAmount, formatMoney } from '@/utils/money'
import { CategoryIcon } from './CategoryIcon'
import { myShare, paidThroughLabel, payerLabel } from './expenseRules'

/**
 * The Expenses page's table (mobile-first spec §10): one row per expense.
 * A narrow table shows the title (with category, date, "Paid through: Event
 * Fund" or who paid, receipts and any status under it) and the amount; wider
 * ones add paid through and status, then date, category, people and your share.
 * A row opens the expense; the title is the link.
 */
export function ExpensesTable({ expenses, currency, meId, nameOf, hrefFor }) {
  const navigate = useNavigate()
  const columns = [
    {
      key: 'expense',
      header: 'Expense',
      render: (e) => {
        const voided = e.status === 'voided'
        return (
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden shrink-0 @sm:block">
              <CategoryIcon icon={e.category?.icon} />
            </span>
            <div className="min-w-0">
              <Link
                to={hrefFor(e)}
                onClick={(event) => event.stopPropagation()}
                className={cn(
                  'font-medium break-words text-ink hover:underline',
                  voided && 'text-ink-muted line-through',
                )}
              >
                {e.title}
              </Link>
              <p className="text-xs text-ink-muted @4xl:hidden">
                {e.category?.name ?? 'Uncategorised'} · {formatDate(e.expense_date)}
              </p>
              <p className="text-xs text-ink @lg:hidden">{paidThroughLabel(e, nameOf)}</p>
              {(e.attachment_count > 0 || e.status !== 'approved') && (
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                  {e.attachment_count > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Paperclip className="size-3" aria-hidden="true" />
                      {e.attachment_count === 1 ? 'Receipt' : `${e.attachment_count} receipts`}
                    </span>
                  )}
                  {e.status !== 'approved' && (
                    <span className="@lg:hidden">
                      <StatusBadge kind="expense" status={e.status} />
                    </span>
                  )}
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
      hideBelow: 'xl',
      className: 'whitespace-nowrap',
      render: (e) => formatDate(e.expense_date),
    },
    { key: 'category', header: 'Category', hideBelow: 'xl', render: (e) => e.category?.name ?? 'Uncategorised' },
    { key: 'paidThrough', header: 'Paid through', hideBelow: 'md', render: (e) => payerLabel(e, nameOf) },
    {
      key: 'people',
      header: 'People',
      align: 'right',
      hideBelow: 'xl',
      render: (e) => e.splits.length,
    },
    {
      key: 'share',
      header: 'Your share',
      align: 'right',
      hideBelow: 'xl',
      render: (e) => {
        const share = myShare(e, meId)
        return share === null || e.status === 'voided' ? '—' : formatMoney(share, currency)
      },
    },
    {
      key: 'status',
      header: 'Status',
      hideBelow: 'md',
      render: (e) => <StatusBadge kind="expense" status={e.status} />,
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (e) => (
        <span className={cn('font-semibold', e.status === 'voided' && 'text-ink-muted line-through')}>
          {formatAmount(e.amount, currency)}
        </span>
      ),
    },
  ]

  return (
    <DataTable
      caption="Expenses"
      columns={columns}
      rows={expenses}
      empty={null}
      onRowClick={(e) => navigate(hrefFor(e))}
    />
  )
}
