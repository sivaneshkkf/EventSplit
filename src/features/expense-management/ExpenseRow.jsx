import { ChevronRight, Paperclip } from 'lucide-react'
import { Link } from 'react-router'
import { StatusBadge } from '@/components/common/StatusBadge'
import { cn } from '@/utils/cn'
import { formatDate } from '@/utils/dates'
import { formatAmount, formatMoney } from '@/utils/money'
import { CategoryIcon } from './CategoryIcon'
import { myShare, paidThroughLabel } from './expenseRules'

/**
 * One expense as a card (mobile-first spec §10): title and amount, category
 * and date, "Paid through: Event Fund" or who paid, then people, receipts,
 * your share and (when not approved) the status.
 */
export function ExpenseRow({ expense, currency, meId, nameOf, to }) {
  const share = myShare(expense, meId)
  const voided = expense.status === 'voided'
  return (
    <li>
      <Link
        to={to}
        className="flex items-center gap-3 rounded-xl border border-line bg-card p-3 transition-colors hover:border-brand/40 focus-visible:outline-2 focus-visible:outline-brand sm:p-4"
      >
        <CategoryIcon icon={expense.category?.icon} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <p className={cn('truncate font-medium text-ink', voided && 'text-ink-muted line-through')}>
              {expense.title}
            </p>
            <p className={cn('shrink-0 font-semibold text-ink tabular-nums', voided && 'text-ink-muted line-through')}>
              {formatAmount(expense.amount, currency)}
            </p>
          </div>
          <p className="mt-0.5 truncate text-sm text-ink-muted">
            {expense.category?.name ?? 'Uncategorised'} · {formatDate(expense.expense_date)}
          </p>
          <p className="mt-0.5 truncate text-sm text-ink">{paidThroughLabel(expense, nameOf)}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
            <span>
              {expense.splits.length} {expense.splits.length === 1 ? 'person' : 'people'}
            </span>
            {expense.attachment_count > 0 && (
              <span className="inline-flex items-center gap-1">
                <Paperclip className="size-3" aria-hidden="true" />
                {expense.attachment_count === 1 ? 'Receipt' : `${expense.attachment_count} receipts`}
              </span>
            )}
            {share !== null && !voided && <span className="text-ink">Your share {formatMoney(share, currency)}</span>}
            {expense.status !== 'approved' && <StatusBadge kind="expense" status={expense.status} />}
          </div>
        </div>
        <ChevronRight className="hidden size-4 shrink-0 text-ink-muted sm:block" aria-hidden="true" />
      </Link>
    </li>
  )
}
