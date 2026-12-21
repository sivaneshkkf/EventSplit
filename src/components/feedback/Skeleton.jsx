import { cn } from '@/utils/cn'

export function Skeleton({ className }) {
  return (
    <div
      className={cn(
        'animate-shimmer rounded-md bg-[linear-gradient(90deg,var(--color-line)_25%,var(--color-canvas)_50%,var(--color-line)_75%)] bg-size-[200%_100%]',
        className,
      )}
      aria-hidden="true"
    />
  )
}

/** A labelled group of skeleton lines, announced once to screen readers. */
export function SkeletonBlock({ lines = 3, label = 'Loading', className }) {
  return (
    <div className={cn('space-y-3', className)} role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} className={cn('h-4', index === lines - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  )
}
