import { FileText, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/common/Badge'
import { Button } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { SearchField } from '@/components/forms/SearchField'
import { SelectField } from '@/components/forms/SelectField'
import { SwitchField } from '@/components/forms/SwitchField'
import { TextField } from '@/components/forms/TextField'
import { PAYMENT_METHODS } from '@/config/constants'
import { PAYMENT_METHOD_LABELS } from '@/features/settlement-management/settlementRules'
import { useCollectionPayments } from '@/hooks/useCollection'
import { getCollectionReceiptUrl } from '@/services/collection.service'
import { formatDate } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { formatMoney } from '@/utils/money'
import { filterPaymentHistory, PAYMENT_HISTORY_DEFAULTS, receivedTotalPaise } from './collectionRules'

function PaymentCard({ payment, currency, canReverse, onReverse, onReceipt, opening }) {
  const reversed = payment.status === 'reversed'
  return (
    <li className="rounded-xl border border-line bg-card p-3 sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{payment.member_name}</p>
          <p className="text-sm text-ink-muted">
            {formatDate(payment.payment_date)} ·{' '}
            {PAYMENT_METHOD_LABELS[payment.payment_method] ?? payment.payment_method}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p
            className={`font-semibold tabular-nums ${reversed ? 'text-ink-muted line-through' : 'text-ink'}`}
            aria-label={reversed ? `Reversed: ${formatMoney(payment.amountPaise, currency)}` : undefined}
          >
            {formatMoney(payment.amountPaise, currency)}
          </p>
          {reversed && <Badge tone="pay">Reversed</Badge>}
        </div>
      </div>
      <dl className="mt-2 space-y-0.5 text-xs text-ink-muted">
        {payment.reference_number && (
          <div className="flex gap-1">
            <dt>Reference</dt>
            <dd className="min-w-0 break-all text-ink">{payment.reference_number}</dd>
          </div>
        )}
        {payment.notes && (
          <div className="flex gap-1">
            <dt>Notes</dt>
            <dd className="min-w-0 break-words text-ink">{payment.notes}</dd>
          </div>
        )}
        <div className="flex gap-1">
          <dt>Recorded by</dt>
          <dd className="text-ink">{payment.recorded_by_name}</dd>
        </div>
        {reversed && (
          <div className="flex gap-1">
            <dt>Reversed by</dt>
            <dd className="min-w-0 break-words text-ink">
              {payment.reversed_by_name}: “{payment.reversal_reason}”
            </dd>
          </div>
        )}
      </dl>
      {(payment.receipt_path || (canReverse && !reversed)) && (
        <div className="mt-2 flex flex-wrap justify-end gap-1">
          {payment.receipt_path && (
            <Button
              variant="ghost"
              size="sm"
              icon={FileText}
              loading={opening === payment.receipt_path}
              onClick={() => onReceipt(payment.receipt_path)}
            >
              Receipt
            </Button>
          )}
          {canReverse && !reversed && (
            <Button variant="ghost" size="sm" icon={Undo2} onClick={() => onReverse(payment)}>
              Reverse
            </Button>
          )}
        </div>
      )}
    </li>
  )
}

/**
 * Collection payment history (mobile-first spec §8): every payment as its
 * own card (date, participant, amount, method, reference, notes, recorded
 * by), searchable by participant and filterable by date and method.
 * Corrections are reversals: the original stays, marked reversed, and no
 * longer counts. Managers see everyone's payments; others see their own.
 */
export function PaymentHistory({ eventId, currency, canReverse, onReverse }) {
  const payments = useCollectionPayments(eventId)
  const [filters, setFilters] = useState(PAYMENT_HISTORY_DEFAULTS)
  const [opening, setOpening] = useState(null)
  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value }))
  const visible = filterPaymentHistory(payments.data, filters)
  const filtered = JSON.stringify(filters) !== JSON.stringify(PAYMENT_HISTORY_DEFAULTS)

  async function openReceipt(path) {
    setOpening(path)
    try {
      window.open(await getCollectionReceiptUrl(path), '_blank', 'noopener')
    } catch (error) {
      toast.error(getErrorMessage(error, 'Couldn’t open the receipt.'))
    } finally {
      setOpening(null)
    }
  }

  return (
    <Card>
      <CardHeader
        title="Payment history"
        description="Every payment is kept. A mistake is corrected by reversing it, never by deleting it."
      />
      {payments.isPending ? (
        <SkeletonBlock lines={4} label="Loading payment history" />
      ) : payments.isError ? (
        <ErrorMessage
          title="Couldn't load the payment history"
          error={payments.error}
          onRetry={() => payments.refetch()}
          retrying={payments.isFetching}
        />
      ) : payments.data.length === 0 ? (
        <p className="text-sm text-ink-muted">No collection payments recorded yet.</p>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-print="hide">
            <SearchField
              label="Search by participant"
              placeholder="Participant name"
              value={filters.query}
              onChange={set('query')}
              className="sm:col-span-2 lg:col-span-1"
            />
            <SelectField
              label="Method"
              placeholder="Any method"
              options={PAYMENT_METHODS}
              value={filters.method}
              onChange={(e) => set('method')(e.target.value)}
            />
            <TextField label="From" type="date" value={filters.from} onChange={(e) => set('from')(e.target.value)} />
            <TextField label="To" type="date" value={filters.to} onChange={(e) => set('to')(e.target.value)} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SwitchField
              label="Show reversed payments"
              checked={filters.showReversed}
              onChange={(e) => set('showReversed')(e.target.checked)}
            />
            <p className="text-sm text-ink-muted" aria-live="polite">
              {visible.length} {visible.length === 1 ? 'payment' : 'payments'} ·{' '}
              <span className="font-medium text-ink tabular-nums">
                {formatMoney(receivedTotalPaise(visible), currency)}
              </span>{' '}
              received
              {filtered && (
                <Button variant="ghost" size="sm" className="ml-1" onClick={() => setFilters(PAYMENT_HISTORY_DEFAULTS)}>
                  Clear filters
                </Button>
              )}
            </p>
          </div>
          {visible.length ? (
            <ul className="grid gap-3 lg:grid-cols-2" aria-label="Collection payments">
              {visible.map((p) => (
                <PaymentCard
                  key={p.id}
                  payment={p}
                  currency={currency}
                  canReverse={canReverse}
                  onReverse={onReverse}
                  onReceipt={openReceipt}
                  opening={opening}
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">No payments match these filters.</p>
          )}
        </div>
      )}
    </Card>
  )
}
