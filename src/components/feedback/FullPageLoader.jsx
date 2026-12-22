import { Spinner } from '@/components/common/Spinner'
import { cn } from '@/utils/cn'

/** `onPhoto`: inside AuthLayout, where phones and tablets show it over the dark photo. */
export function FullPageLoader({ label = 'Loading…', onPhoto = false }) {
  return (
    <div
      className={cn(
        'flex min-h-[60dvh] flex-col items-center justify-center gap-3',
        onPhoto ? 'text-white lg:text-ink-muted' : 'text-ink-muted',
      )}
      role="status"
      aria-live="polite"
    >
      <Spinner className={cn('size-7', onPhoto ? 'text-sun-yellow lg:text-brand' : 'text-brand')} />
      <p
        className={cn('text-sm', onPhoto && 'rounded-full bg-storm-gray-deep/60 px-4 py-1.5 lg:bg-transparent lg:p-0')}
      >
        {label}
      </p>
    </div>
  )
}
