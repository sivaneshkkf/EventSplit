import { CategoryIcon } from '@/features/expense-management/CategoryIcon'
import { formatMoney } from '@/utils/money'

/**
 * Spending by category as ranked bars (spec §10.2, §5.2): one hue, longest
 * first, each with its name, amount and share of the total. Easier to compare
 * than a donut, readable on a phone, and the numbers are always visible, so
 * colour is never needed to tell categories apart.
 *
 * rows: [{ key, name, icon, amountPaise }]
 */
export function CategoryBars({ rows, currency, label = 'Spending by category' }) {
  const total = rows.reduce((sum, r) => sum + r.amountPaise, 0)
  const max = Math.max(...rows.map((r) => r.amountPaise), 1)
  return (
    <ul className="space-y-3" aria-label={label}>
      {rows.map((row) => {
        const percent = total ? Math.round((row.amountPaise / total) * 1000) / 10 : 0
        return (
          <li key={row.key} className="flex items-center gap-3">
            <CategoryIcon icon={row.icon} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-ink">{row.name}</span>
                <span className="shrink-0 font-medium text-ink tabular-nums">
                  {formatMoney(row.amountPaise, currency)}
                  <span className="ml-2 inline-block w-12 text-right text-xs font-normal text-ink-muted">
                    {percent}%
                  </span>
                </span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-line" aria-hidden="true">
                <div
                  className="h-2 rounded-full bg-brand-strong"
                  style={{ width: `${Math.max((row.amountPaise / max) * 100, row.amountPaise > 0 ? 2 : 0)}%` }}
                />
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
