import { FileText, Pencil, Plus, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/common/Badge'
import { Button } from '@/components/common/Button'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { Modal } from '@/components/modals/Modal'
import { REFUND_METHODS } from '@/config/constants'
import { PAYMENT_METHOD_LABELS } from '@/features/settlement-management/settlementRules'
import { useMemberHistory } from '@/hooks/useCollection'
import { getCollectionReceiptUrl } from '@/services/collection.service'
import { formatDate } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { formatMoney } from '@/utils/money'
import { COLLECTION_STATUS, collectionStatus, remainingPaise } from './collectionRules'

const REFUND_LABELS = Object.fromEntries(REFUND_METHODS.map((m) => [m.value, m.label]))

/**
 * One participant's contribution (INITIAL_COLLECTION_SPEC §5C): expected,
 * received, remaining, status and every payment, reversals included, plus
 * refunds and adjustments. Visible to the member themselves and to managers.
 */
export function MemberPaymentsModal({
  eventId,
  member,
  currency = 'INR',
  permissions,
  onRecord,
  onAdjustExpected,
  onReverse,
  onClose,
}) {
  const history = useMemberHistory(eventId, member.memberId)
  const [opening, setOpening] = useState(null)
  const status = COLLECTION_STATUS[collectionStatus(member)]
  const money = (p) => formatMoney(p, currency)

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
    <Modal open onClose={onClose} title={member.name} description="Initial collection" size="lg">
      <div className="space-y-5">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Expected', money(member.expectedPaise)],
            ['Received', money(member.receivedPaise)],
            ['Remaining', money(remainingPaise(member))],
            ['Refunded', money(member.refundedPaise)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-canvas p-3">
              <dt className="text-xs text-ink-muted">{label}</dt>
              <dd className="font-semibold text-ink tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={status.tone}>{status.label}</Badge>
          {member.isCustom && <Badge tone="accent">Custom amount</Badge>}
          <span className="ml-auto flex flex-wrap gap-2">
            {permissions.adjustExpected && (
              <Button variant="secondary" size="sm" icon={Pencil} onClick={onAdjustExpected}>
                Change expected
              </Button>
            )}
            {permissions.record && remainingPaise(member) > 0 && (
              <Button size="sm" icon={Plus} onClick={onRecord}>
                Record payment
              </Button>
            )}
          </span>
        </div>

        <section aria-label="Payment history">
          <h3 className="mb-2 text-sm font-semibold text-ink">Payment history</h3>
          {history.isPending ? (
            <SkeletonBlock lines={3} label="Loading payment history" />
          ) : history.isError ? (
            <ErrorMessage title="Couldn't load the payments" error={history.error} onRetry={() => history.refetch()} />
          ) : history.data.payments.length === 0 && history.data.returns.length === 0 ? (
            <p className="text-sm text-ink-muted">No payments yet.</p>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {history.data.payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                  <span className="w-24 shrink-0 text-ink-muted">{formatDate(p.payment_date)}</span>
                  <span
                    className={`font-semibold tabular-nums ${p.status === 'reversed' ? 'text-ink-muted line-through' : 'text-ink'}`}
                  >
                    {money(p.amountPaise)}
                  </span>
                  <span className="text-ink-muted">{PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method}</span>
                  {p.reference_number && <span className="text-ink-muted">Ref {p.reference_number}</span>}
                  {p.status === 'reversed' && <Badge tone="pay">Reversed</Badge>}
                  <span className="ml-auto flex gap-1">
                    {p.receipt_path && (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={FileText}
                        loading={opening === p.receipt_path}
                        onClick={() => openReceipt(p.receipt_path)}
                      >
                        Receipt
                      </Button>
                    )}
                    {permissions.reverse && p.status === 'received' && (
                      <Button variant="ghost" size="sm" icon={Undo2} onClick={() => onReverse(p)}>
                        Reverse
                      </Button>
                    )}
                  </span>
                  <p className="w-full text-xs text-ink-muted">
                    Recorded by {p.recorded_by_name}
                    {p.notes ? ` · “${p.notes}”` : ''}
                    {p.status === 'reversed' && ` · Reversed by ${p.reversed_by_name}: “${p.reversal_reason}”`}
                  </p>
                </li>
              ))}
              {history.data.returns.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                  <span className="w-24 shrink-0 text-ink-muted">{formatDate(t.transaction_date)}</span>
                  <span className="font-semibold text-ink tabular-nums">
                    {t.direction === 'in' ? '+' : '−'}
                    {money(t.amountPaise)}
                  </span>
                  <span className="text-ink-muted">
                    {t.transaction_type === 'refund' ? (REFUND_LABELS[t.payment_method] ?? 'Refund') : 'Adjustment'}
                  </span>
                  <Badge tone={t.transaction_type === 'refund' ? 'brand' : 'accent'}>
                    {t.transaction_type === 'refund'
                      ? t.payment_method === 'carried_forward'
                        ? 'Carried forward'
                        : 'Refund'
                      : `Adjustment ${t.direction}`}
                  </Badge>
                  {t.reference_number && <span className="text-ink-muted">Ref {t.reference_number}</span>}
                  <p className="w-full text-xs text-ink-muted">
                    Recorded by {t.recorded_by_name}
                    {t.notes ? ` · “${t.notes}”` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  )
}
