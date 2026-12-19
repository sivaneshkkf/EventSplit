import { CircleAlert, RefreshCw } from 'lucide-react'
import { Button } from '@/components/common/Button'
import { cn } from '@/utils/cn'
import { getErrorMessage } from '@/utils/errors'

/** Inline error block with an optional retry (spec §22: never swallow errors). */
export function ErrorMessage({ title = 'Something went wrong', error, message, onRetry, retrying = false, className }) {
  return (
    <div role="alert" className={cn('flex gap-3 rounded-xl border border-pay/30 bg-pay/5 p-4', className)}>
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-pay" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-sm break-words text-ink-muted">{message ?? getErrorMessage(error)}</p>
        {onRetry && (
          <Button variant="secondary" size="sm" className="mt-3" icon={RefreshCw} loading={retrying} onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    </div>
  )
}
