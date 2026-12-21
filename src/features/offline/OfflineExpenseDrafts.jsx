import { CloudOff } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/common/Badge'
import { Button } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { Modal } from '@/components/modals/Modal'
import { formatDate } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { formatAmount } from '@/utils/money'
import { DRAFT_STATUS } from './expenseQueue'

function Version({ title, heading, version, currency }) {
  return (
    <section className="min-w-0 rounded-lg border border-line p-3" aria-label={heading}>
      <h3 className="text-xs font-medium tracking-wide text-ink-muted uppercase">{heading}</h3>
      <dl className="mt-2 space-y-1.5 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Title</dt>
          <dd className="min-w-0 truncate text-ink">{title}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Amount</dt>
          <dd className="font-semibold text-ink tabular-nums">{formatAmount(version.amount, currency)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Date</dt>
          <dd className="text-ink">{formatDate(version.expenseDate) ?? '—'}</dd>
        </div>
        {version.status && (
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">Status</dt>
            <dd className="text-ink capitalize">
              {version.status}
              {version.version ? ` · version ${version.version}` : ''}
            </dd>
          </div>
        )}
      </dl>
    </section>
  )
}

/**
 * Both versions side by side (spec §16.1: conflicts are handled explicitly,
 * never by silently overwriting the newer server record).
 */
function ConflictModal({ draft, currency, onResolve, onClose }) {
  const [pending, setPending] = useState(null)
  async function choose(choice) {
    setPending(choice)
    try {
      await onResolve(draft.id, choice)
      toast.success(choice === 'server' ? 'Kept the version on the server.' : 'Your version is saved.')
      onClose()
    } catch (error) {
      toast.error(
        getErrorMessage(error, 'Couldn’t save your version.') +
          ' It may have changed again; reload the list to see the latest.',
      )
    } finally {
      setPending(null)
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="This expense changed on the server"
      description="It was saved while you were offline and someone edited it since. Choose which version to keep; nothing is overwritten until you do."
      size="lg"
      dismissible={!pending}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => choose('server')}
            loading={pending === 'server'}
            disabled={Boolean(pending)}
            fullWidth
            className="sm:w-auto"
          >
            Keep the server version
          </Button>
          <Button
            onClick={() => choose('mine')}
            loading={pending === 'mine'}
            disabled={Boolean(pending)}
            fullWidth
            className="sm:w-auto"
          >
            Use my version
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Version
          heading="On the server (newer)"
          title={draft.server.title}
          version={draft.server}
          currency={currency}
        />
        <Version
          heading="Saved on this device"
          title={draft.values.title}
          version={{ amount: draft.values.amount, expenseDate: draft.values.expenseDate }}
          currency={currency}
        />
      </div>
      <p className="mt-3 text-xs text-ink-muted">
        “Use my version” saves your details as an edit, only if the server version hasn’t changed again; an approved
        expense edited by a participant goes back for approval.
      </p>
    </Modal>
  )
}

/**
 * Expenses this user created offline for the event (spec §16.1, step 4):
 * shown above the list, marked, and not counted in any total until the
 * server has them.
 */
export function OfflineExpenseDrafts({ drafts, currency, onRetry, onDiscard, onResolve }) {
  const [reviewing, setReviewing] = useState(null)
  const visible = drafts.filter((d) => d.status !== 'synced' || d.error)
  if (!visible.length) return null
  return (
    <Card>
      <CardHeader
        icon={CloudOff}
        title="Saved on this device"
        description="Created offline. They aren’t part of the totals or balances until the server has them."
      />
      <ul className="divide-y divide-line rounded-lg border border-line" aria-label="Expenses saved on this device">
        {visible.map((d) => {
          const status = DRAFT_STATUS[d.status]
          return (
            <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-3 text-sm">
              <CloudOff className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-medium text-ink">{d.values.title}</span>
              <span className="text-ink tabular-nums">{formatAmount(d.values.amount, currency)}</span>
              <Badge tone={status.tone}>{d.status === 'synced' ? 'Synced, receipts missing' : status.label}</Badge>
              <span className="flex w-full flex-wrap justify-end gap-1 sm:w-auto">
                {d.status === 'conflict' && (
                  <Button size="sm" onClick={() => setReviewing(d)}>
                    Choose version
                  </Button>
                )}
                {d.status === 'failed' && (
                  <Button size="sm" variant="secondary" onClick={() => onRetry(d.id)}>
                    Try again
                  </Button>
                )}
                {d.status !== 'synced' ? (
                  <Button size="sm" variant="ghost" onClick={() => onDiscard(d.id)}>
                    Discard
                  </Button>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => onDiscard(d.id)}>
                    Dismiss
                  </Button>
                )}
              </span>
              <p className="w-full text-xs text-ink-muted">
                {formatDate(d.values.expenseDate)}
                {d.receipts?.length
                  ? ` · ${d.receipts.length} ${d.receipts.length === 1 ? 'receipt' : 'receipts'} kept on this device`
                  : ''}
                {d.status === 'pending_sync' && ' · sends automatically when you’re online'}
              </p>
              {d.error && (
                <p className="w-full text-xs text-pay" role="alert">
                  {d.status === 'synced' ? `${d.error}. Add them from the expense’s page.` : d.error}
                </p>
              )}
            </li>
          )
        })}
      </ul>
      {reviewing && (
        <ConflictModal draft={reviewing} currency={currency} onResolve={onResolve} onClose={() => setReviewing(null)} />
      )}
    </Card>
  )
}
