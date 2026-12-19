import { ArrowRight, Check, ExternalLink, MoreVertical, Paperclip, X } from 'lucide-react'
import { Button } from '@/components/common/Button'
import { Menu } from '@/components/common/Menu'
import { StatusBadge } from '@/components/common/StatusBadge'
import { formatDate, formatRelative } from '@/utils/dates'
import { formatAmount } from '@/utils/money'
import { PAYMENT_METHOD_LABELS } from './settlementRules'

function statusNote(settlement, nameOf) {
  switch (settlement.status) {
    case 'pending':
      return `Waiting for ${nameOf(settlement.to_member_id)} to confirm`
    case 'confirmed':
      return settlement.confirmed_by && settlement.confirmed_by !== settlement.to_member_id
        ? `Confirmed by ${nameOf(settlement.confirmed_by)} ${formatRelative(settlement.confirmed_at)}`
        : `Confirmed ${formatRelative(settlement.confirmed_at)}`
    case 'rejected':
      return `Rejected by ${nameOf(settlement.confirmed_by)}${settlement.review_note ? `: “${settlement.review_note}”` : ''}`
    case 'cancelled':
      return `Cancelled${settlement.review_note ? `: “${settlement.review_note}”` : ''}`
    default:
      return null
  }
}

/**
 * One payment (spec §9.3): who paid whom, how much, how, its status and the
 * actions the viewer may take. `actions` from settlementPermissions;
 * `onAction(kind, settlement)` runs them.
 */
export function SettlementRow({ settlement, currency, nameOf, meId, actions, proofUrl, busy = false, onAction }) {
  const you = (id) => (id === meId ? ' (you)' : '')
  const details = [
    PAYMENT_METHOD_LABELS[settlement.payment_method],
    settlement.reference_number && `Ref ${settlement.reference_number}`,
    settlement.paid_at && `Paid ${formatDate(settlement.paid_at.slice(0, 10))}`,
    settlement.created_by !== settlement.from_member_id && `Recorded by ${nameOf(settlement.created_by)}`,
  ].filter(Boolean)
  const menu = [
    actions.addProof && {
      key: 'proof',
      label: 'Attach proof',
      icon: Paperclip,
      onSelect: () => onAction('proof', settlement),
    },
    actions.cancel && {
      key: 'cancel',
      label: 'Cancel payment',
      icon: X,
      tone: 'danger',
      onSelect: () => onAction('cancel', settlement),
    },
  ].filter(Boolean)

  return (
    <li className="rounded-xl border border-line bg-card p-3 sm:p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm font-medium text-ink">
            <span className="break-words">
              {nameOf(settlement.from_member_id)}
              <span className="font-normal text-ink-muted">{you(settlement.from_member_id)}</span>
            </span>
            <ArrowRight className="size-4 shrink-0 text-ink-muted" aria-label="paid" />
            <span className="break-words">
              {nameOf(settlement.to_member_id)}
              <span className="font-normal text-ink-muted">{you(settlement.to_member_id)}</span>
            </span>
          </p>
          <p className="mt-1 text-xs text-ink-muted">{details.join(' · ')}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-semibold text-ink tabular-nums">{formatAmount(settlement.amount, currency)}</p>
          <StatusBadge kind="settlement" status={settlement.status} className="mt-1" />
        </div>
        {menu.length > 0 && (
          <Menu
            triggerLabel="More actions for this payment"
            trigger={<MoreVertical className="size-5 text-ink-muted" aria-hidden="true" />}
            items={menu}
          />
        )}
      </div>
      {settlement.notes && <p className="mt-2 text-sm break-words text-ink">{settlement.notes}</p>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-xs break-words text-ink-muted">{statusNote(settlement, nameOf)}</p>
        {settlement.proof_path &&
          (proofUrl ? (
            <a
              href={proofUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-strong hover:underline"
            >
              <ExternalLink className="size-3.5" aria-hidden="true" />
              View proof
            </a>
          ) : (
            <span className="text-xs text-ink-muted">Proof attached</span>
          ))}
      </div>
      {(actions.confirm || actions.reject) && (
        <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:justify-end">
          {actions.reject && (
            <Button
              variant="secondary"
              size="sm"
              icon={X}
              disabled={busy}
              onClick={() => onAction('reject', settlement)}
            >
              Not received
            </Button>
          )}
          {actions.confirm && (
            <Button size="sm" icon={Check} loading={busy} onClick={() => onAction('confirm', settlement)}>
              Confirm received
            </Button>
          )}
        </div>
      )}
    </li>
  )
}
