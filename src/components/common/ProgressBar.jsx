import { cn } from '@/utils/cn'

/**
 * A horizontal progress bar (0–100). The fill grows in from empty when it
 * first appears and eases to new values; "reduce motion" skips both. Sun
 * yellow while in progress, green once complete. The percent is always
 * shown as text beside it, so the colours are not the only cue.
 */
export function ProgressBar({ value, label, className }) {
  const percent = Math.max(0, Math.min(100, Number(value) || 0))
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      className={cn('h-2.5 overflow-hidden rounded-full bg-pale-sky', className)}
    >
      <div
        className={cn(
          'h-full animate-progress-in rounded-full transition-[width] duration-700 ease-out',
          percent >= 100 ? 'bg-receive' : 'bg-sun-yellow shadow-[inset_0_0_0_1px_rgb(30_37_45/0.12)]',
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}
