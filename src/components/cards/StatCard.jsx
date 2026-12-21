import { Skeleton } from '@/components/feedback/Skeleton'
import { cn } from '@/utils/cn'

const VALUE_TONES = {
  default: 'text-ink',
  receive: 'text-receive',
  pay: 'text-pay',
  pending: 'text-pending',
  muted: 'text-ink-muted',
}

const ICON_TONES = {
  brand: 'bg-gradient-primary text-white',
  receive: 'bg-receive/10 text-receive',
  pay: 'bg-pay/10 text-pay',
  pending: 'bg-pending/10 text-pending',
  accent: 'bg-light-grey/70 text-slate-blue',
}

/**
 * Statistic card: label, a soft icon, a large value and a hint. `hint`
 * should carry a word, not just colour. `value` may be a node (e.g. one
 * line per currency).
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
  iconTone = 'brand',
  loading = false,
  className,
}) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-xl border border-line bg-card p-4 shadow-xs transition-[box-shadow,transform] duration-200 hover:-translate-y-px hover:shadow-md',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-ink-muted">{label}</p>
        {Icon && (
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-lg shadow-xs',
              ICON_TONES[iconTone] ?? ICON_TONES.brand,
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )}
      </div>
      {loading ? (
        <Skeleton className="mt-2 h-7 w-24" />
      ) : (
        <div
          className={cn(
            'mt-1 text-2xl font-bold tracking-tight tabular-nums',
            VALUE_TONES[tone] ?? VALUE_TONES.default,
          )}
        >
          {value}
        </div>
      )}
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  )
}
