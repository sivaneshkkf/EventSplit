import { ArrowRight, Check, ExternalLink, MoreVertical, Paperclip, X } from 'lucide-react'
import { Menu } from '@/components/common/Menu'
import { StatusBadge } from '@/components/common/StatusBadge'
import { CellActions, DataTable } from '@/components/tables/DataTable'
import { formatDate } from '@/utils/dates'
import { formatAmount } from '@/utils/money'
import { settlementDetails, settlementStatusNote } from './settlementRules'

/**
 * The payment history on the Split page's Payments view, as a table: who
 * paid whom (with method, reference and where it stands), the amount and
 * status, and a "⋯" menu with the actions the viewer may take (confirm, not
 * received, attach proof, cancel). Phones show the payment, amount and menu.
 * `actionsFor(settlement)` from settlementPermissions; `onAction(kind, s)` runs them.
 */
export function SettlementsTable({ settlements, currency, nameOf, meId, actionsFor, proofUrls, onAction }) {
  const you = (id) => (id === meId ? ' (you)' : '')
  const dateOf = (s) => formatDate((s.paid_at ?? s.created_at).slice(0, 10))

  const columns = [
    { key: 'date', header: 'Date', hideBelow: 'md', className: 'whitespace-nowrap', render: dateOf },
    {
      key: 'payment',
      header: 'Payment',
      render: (s) => {
        const proofUrl = proofUrls?.[s.proof_path]
        return (
          <div className="min-w-0">
            <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 font-medium">
              <span className="break-words">
                {nameOf(s.from_member_id)}
                <span className="font-normal text-ink-muted">{you(s.from_member_id)}</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-ink-muted" aria-label="paid" />
              <span className="break-words">
                {nameOf(s.to_member_id)}
                <span className="font-normal text-ink-muted">{you(s.to_member_id)}</span>
              </span>
            </p>
            <p className="text-xs text-ink-muted">{settlementDetails(s, nameOf).join(' · ')}</p>
            <p className="text-xs break-words text-ink-muted">{settlementStatusNote(s, nameOf)}</p>
            {s.notes && <p className="text-xs break-words text-ink">{s.notes}</p>}
            {s.proof_path &&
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
        )
      },
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (s) => (
        <div className="flex flex-col items-end gap-1">
          <span className="font-semibold">{formatAmount(s.amount, currency)}</span>
          <StatusBadge kind="settlement" status={s.status} />
        </div>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      className: 'w-px',
      render: (s) => {
        const actions = actionsFor(s)
        const items = [
          actions.confirm && {
            key: 'confirm',
            label: 'Confirm received',
            icon: Check,
            onSelect: () => onAction('confirm', s),
          },
          actions.reject && { key: 'reject', label: 'Not received', icon: X, onSelect: () => onAction('reject', s) },
          actions.addProof && {
            key: 'proof',
            label: 'Attach proof',
            icon: Paperclip,
            onSelect: () => onAction('proof', s),
          },
          actions.cancel && {
            key: 'cancel',
            label: 'Cancel payment',
            icon: X,
            tone: 'danger',
            onSelect: () => onAction('cancel', s),
          },
        ].filter(Boolean)
        return items.length ? (
          <CellActions>
            <Menu
              floating
              triggerLabel={`Actions for ${formatAmount(s.amount, currency)} from ${nameOf(s.from_member_id)} to ${nameOf(s.to_member_id)}`}
              trigger={<MoreVertical className="size-5 text-ink-muted" aria-hidden="true" />}
              items={items}
            />
          </CellActions>
        ) : null
      },
    },
  ]

  return <DataTable caption="Payments" columns={columns} rows={settlements} empty={null} />
}
