import { Spinner } from '@/components/common/Spinner'

export function FullPageLoader({ label = 'Loading…' }) {
  return (
    <div
      className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 text-ink-muted"
      role="status"
      aria-live="polite"
    >
      <Spinner className="size-7 text-brand" />
      <p className="text-sm">{label}</p>
    </div>
  )
}
