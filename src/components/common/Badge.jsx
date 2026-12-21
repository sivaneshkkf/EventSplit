import { cn } from '@/utils/cn'

/**
 * Tinted background + coloured dot, with ink-coloured text. Several palette
 * colours (pending orange, receive green) are too light for small text on a
 * light background, so the text stays dark for contrast and the palette
 * colour carries the status visually.
 */
const TONES = {
  brand: { bg: 'bg-brand/10', dot: 'bg-brand' },
  accent: { bg: 'bg-sun-yellow/40', dot: 'bg-storm-gray' },
  receive: { bg: 'bg-receive/10', dot: 'bg-receive' },
  pay: { bg: 'bg-pay/10', dot: 'bg-pay' },
  pending: { bg: 'bg-pending/15', dot: 'bg-pending' },
  ink: { bg: 'bg-ink/10', dot: 'bg-ink' },
  muted: { bg: 'bg-pale-sky/80', dot: 'bg-ink-muted' },
}

export function Badge({ tone = 'muted', className, children }) {
  const { bg, dot } = TONES[tone] ?? TONES.muted
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-ink',
        bg,
        className,
      )}
      data-tone={tone}
    >
      <span className={cn('size-1.5 rounded-full', dot)} aria-hidden="true" />
      {children}
    </span>
  )
}
