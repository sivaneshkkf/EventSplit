import { Skeleton } from '@/components/feedback/Skeleton'
import { SurfaceWaves } from '@/components/common/SurfaceWaves'
import { cn } from '@/utils/cn'

const VALUE_TONES = {
  default: 'text-ink',
  receive: 'text-receive',
  pay: 'text-pay',
  pending: 'text-pending',
  muted: 'text-ink-muted',
}

/** Each colour family: a soft tinted surface and its icon circle. */
const LOOKS = {
  brand: {
    surface: 'border-pale-sky-deep/60 bg-linear-to-br from-pale-sky/80 to-[#f7fafc]',
    icon: 'bg-pale-sky-deep/80 text-storm-gray',
  },
  receive: {
    surface: 'border-receive/15 bg-linear-to-br from-[#e3f3ec] to-[#f6fbf9]',
    icon: 'bg-receive/12 text-receive',
  },
  pending: {
    surface: 'border-pending/15 bg-linear-to-br from-[#fbeee3] to-[#fdf8f4]',
    icon: 'bg-pending/12 text-pending',
  },
  pay: {
    surface: 'border-pay/15 bg-linear-to-br from-[#fbe9e7] to-[#fdf7f6]',
    icon: 'bg-pay/10 text-pay',
  },
  accent: {
    surface: 'border-sun-yellow/40 bg-linear-to-br from-sun-yellow/20 to-[#fffdf4]',
    icon: 'bg-sun-yellow text-storm-gray',
  },
}

/**
 * A figure: an icon in a soft circle, a label, a large value and a hint
 * (`hint` should carry a word, not just colour; `value` may be a node).
 *
 * The card takes the colour of its value when that is a money colour
 * (receive, pending, pay), else of `iconTone`. `variant="dark"` is the storm
 * gray highlight card (one key figure per page) with its icon in sun yellow
 * and an optional large sun yellow `decorIcon` on the right.
 *
 * The narrowest cards (two per row on a 320px phone) put the icon above the
 * label; from 9.5rem the label sits beside the icon with the value on its
 * own line; from 15rem the icon gets its own column.
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
  iconTone = 'brand',
  variant = 'tinted',
  decorIcon: DecorIcon,
  loading = false,
  className,
}) {
  const dark = variant === 'dark'
  const look = LOOKS[['receive', 'pending', 'pay'].includes(tone) ? tone : iconTone] ?? LOOKS.brand
  // With an icon, wide cards move the value and hint into the second column.
  const beside = Icon ? '@[15rem]:col-span-1 @[15rem]:col-start-2' : ''

  return (
    <div
      data-stat-card=""
      data-surface={dark ? 'dark' : undefined}
      className={cn(
        '@container relative isolate min-w-0 overflow-hidden rounded-2xl border p-3.5 shadow-xs sm:p-4',
        'transition-[box-shadow,transform] duration-200 hover:-translate-y-px hover:shadow-md',
        dark ? 'border-transparent bg-gradient-primary text-white shadow-md' : look.surface,
        className,
      )}
    >
      {dark && <SurfaceWaves />}
      <div
        className={cn(
          'grid items-center gap-x-3 gap-y-0.5 @[15rem]:items-start',
          Icon ? 'grid-cols-1 @[9.5rem]:grid-cols-[auto_minmax(0,1fr)]' : 'grid-cols-1',
          DecorIcon && 'pr-16',
        )}
      >
        {Icon && (
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-full @[15rem]:row-span-3',
              dark ? 'bg-sun-yellow text-storm-gray shadow-sm' : look.icon,
            )}
          >
            <Icon className="size-5" aria-hidden="true" />
          </span>
        )}
        <p
          className={cn(
            'min-w-0 text-sm font-semibold break-words',
            Icon && 'mt-2 @[9.5rem]:mt-0',
            dark ? 'text-pale-sky' : 'text-ink',
          )}
        >
          {label}
        </p>
        {loading ? (
          <Skeleton className={cn('col-span-full mt-1.5 h-7 w-24', beside)} />
        ) : (
          <div
            className={cn(
              'col-span-full mt-1 text-lg leading-tight font-bold tracking-tight tabular-nums @[9.5rem]:text-xl @[17rem]:text-2xl',
              beside,
              dark ? 'text-white' : (VALUE_TONES[tone] ?? VALUE_TONES.default),
            )}
          >
            {value}
          </div>
        )}
        {hint && (
          <p className={cn('col-span-full mt-0.5 text-xs', beside, dark ? 'text-pale-sky/90' : 'text-ink-muted')}>
            {hint}
          </p>
        )}
      </div>
      {DecorIcon && (
        <DecorIcon
          className="absolute top-1/2 right-4 size-12 -translate-y-1/2 text-sun-yellow sm:right-6 sm:size-14"
          strokeWidth={1.4}
          aria-hidden="true"
        />
      )}
    </div>
  )
}
