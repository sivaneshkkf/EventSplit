import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/common/Button'
import { getErrorMessage } from '@/utils/errors'

/**
 * Last-resort screen for render errors (react-error-boundary). Uses a plain
 * <a> for "home" because it may render outside the router.
 */
export function ErrorFallback({ error, resetErrorBoundary }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas p-6">
      <div role="alert" className="w-full max-w-md rounded-xl border border-line bg-card p-6 text-center">
        <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-pay/10 text-pay">
          <TriangleAlert className="size-6" aria-hidden="true" />
        </span>
        <h1 className="text-lg font-semibold text-ink">Something went wrong</h1>
        <p className="mt-1 text-sm break-words text-ink-muted">{getErrorMessage(error)}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {resetErrorBoundary && <Button onClick={resetErrorBoundary}>Try again</Button>}
          <a
            href="/"
            className="inline-flex h-11 items-center rounded-lg border border-line px-4 text-sm font-medium text-ink hover:bg-canvas"
          >
            Go to dashboard
          </a>
        </div>
      </div>
    </div>
  )
}
