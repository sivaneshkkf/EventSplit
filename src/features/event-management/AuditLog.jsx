import { ShieldCheck } from 'lucide-react'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { auditActionLabel, auditChanges } from '@/features/settlement-management/settlementRules'
import { formatDateTime, formatRelative } from '@/utils/dates'

const show = (value) => {
  if (value === null || value === undefined || value === '') return '—'
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text.length > 120 ? `${text.slice(0, 117)}…` : text
}
const fieldName = (key) => key.replaceAll('_', ' ')

/**
 * The audit log (spec §20): every change with the values before and after,
 * written by the database in the same transaction. Only the organizer and
 * admins can read it (RLS); the activity feed is the members' version.
 */
export function AuditLog({ query, nameOf }) {
  if (query.isPending) return <SkeletonBlock lines={4} label="Loading the audit log" />
  if (query.isError) {
    return (
      <ErrorMessage
        title="Couldn't load the audit log"
        error={query.error}
        onRetry={() => query.refetch()}
        retrying={query.isFetching}
      />
    )
  }
  if (!query.data?.length) {
    return <EmptyState icon={ShieldCheck} title="Nothing recorded yet" className="py-8" />
  }

  return (
    <ul className="divide-y divide-line" aria-label="Audit log">
      {query.data.map((entry) => {
        const changes = auditChanges(entry.old_values, entry.new_values)
        return (
          <li key={entry.id} className="py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="text-sm text-ink">
                <span className="font-medium">{entry.actor_id ? nameOf(entry.actor_id) : 'System'}</span>{' '}
                <span className="text-ink-muted">·</span> {auditActionLabel(entry.action)}
              </p>
              <time
                dateTime={entry.created_at}
                title={formatDateTime(entry.created_at)}
                className="text-xs text-ink-muted"
              >
                {formatRelative(entry.created_at)}
              </time>
            </div>
            {changes.length > 0 && (
              <details className="mt-1 text-xs">
                <summary className="cursor-pointer text-brand-strong">
                  {changes.length} {changes.length === 1 ? 'change' : 'changes'}
                </summary>
                <dl className="mt-2 space-y-1 rounded-lg bg-canvas p-2">
                  {changes.map(({ key, before, after }) => (
                    <div key={key} className="grid gap-x-2 sm:grid-cols-[8rem_1fr]">
                      <dt className="font-medium text-ink capitalize">{fieldName(key)}</dt>
                      <dd className="min-w-0 break-words text-ink-muted">
                        {entry.old_values ? (
                          <>
                            <span className="line-through">{show(before)}</span> →{' '}
                            <span className="text-ink">{show(after)}</span>
                          </>
                        ) : (
                          <span className="text-ink">{show(after)}</span>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
          </li>
        )
      })}
    </ul>
  )
}
