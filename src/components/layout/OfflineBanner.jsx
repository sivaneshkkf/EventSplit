import { CloudOff, RefreshCw } from 'lucide-react'
import { useOfflineSync } from '@/hooks/useOfflineExpenses'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { cn } from '@/utils/cn'

/**
 * Offline status for the whole app (spec §16): what still works, and how
 * many expenses wait to sync. Also runs the sync itself.
 */
export function OfflineBanner({ className }) {
  const online = useOnlineStatus()
  const { pendingCount, syncing } = useOfflineSync()
  const waiting = pendingCount
    ? ` ${pendingCount} ${pendingCount === 1 ? 'expense is' : 'expenses are'} waiting to sync.`
    : ''

  // Online, the banner is only for drafts actually being sent (no flash on every start-up check).
  if (online && !(syncing && pendingCount > 0)) return null
  return (
    <div
      role="status"
      data-print="hide"
      className={cn('border-b border-pending/30 bg-pending/10 px-4 py-2 text-sm text-ink sm:px-6 lg:px-8', className)}
    >
      <p className="mx-auto flex max-w-7xl items-start gap-2">
        {online ? (
          <>
            <RefreshCw className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden="true" />
            <span>Syncing expenses saved offline…</span>
          </>
        ) : (
          <>
            <CloudOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              <strong className="font-semibold">You’re offline.</strong> You’re seeing what was saved on this device.
              New expenses are kept here and sync when you’re back online; approvals, payments and other changes need a
              connection.{waiting}
            </span>
          </>
        )}
      </p>
    </div>
  )
}
