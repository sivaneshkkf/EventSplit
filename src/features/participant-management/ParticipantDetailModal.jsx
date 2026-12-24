import { Link2, Mail, Pencil, Phone, StickyNote } from 'lucide-react'
import { Avatar } from '@/components/common/Avatar'
import { Badge } from '@/components/common/Badge'
import { Button } from '@/components/common/Button'
import { StatusBadge } from '@/components/common/StatusBadge'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { Modal } from '@/components/modals/Modal'
import { COLLECTION_STATUS, collectionStatus } from '@/features/collection/collectionRules'
import { PAYMENT_METHOD_LABELS } from '@/features/settlement-management/settlementRules'
import { useMemberHistory } from '@/hooks/useCollection'
import { childLabel } from '@/utils/childRates'
import { formatDate } from '@/utils/dates'
import { formatMoney } from '@/utils/money'
import { joinState, personalPayments } from './memberRules'

function Figure({ label, children }) {
  return (
    <div className="rounded-lg bg-canvas p-3">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="font-semibold text-ink tabular-nums">{children}</dd>
    </div>
  )
}

/**
 * One participant (mobile-first spec §6): their details, whether they've
 * joined (`note`: their invite link, for managers), collection status
 * and every collection payment (to themselves and to managers), total
 * contributed and personal expense payments. Their share and balance are on
 * the Split page only.
 */
export function ParticipantDetailModal({
  eventId,
  member,
  note,
  contribution,
  balance,
  expenses,
  currency = 'INR',
  canSeeHistory,
  canEdit,
  onEdit,
  onClose,
}) {
  const history = useMemberHistory(eventId, member.id, { enabled: Boolean(contribution) && canSeeHistory })
  const money = (p) => formatMoney(p ?? 0, currency)
  const state = joinState(member)
  const personal = personalPayments(expenses, member.id)
  const status = contribution ? COLLECTION_STATUS[collectionStatus(contribution)] : null

  return (
    <Modal open onClose={onClose} title={member.display_name} size="lg">
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          <Avatar name={member.display_name} size="md" />
          <div className="min-w-0 flex-1 space-y-1 text-sm">
            <div className="flex flex-wrap gap-2">
              <StatusBadge kind="role" status={member.role} />
              {member.is_child && <Badge tone="brand">{childLabel(member)}</Badge>}
              <Badge tone={state.tone}>{state.label}</Badge>
              {status && <Badge tone={status.tone}>Collection: {status.label}</Badge>}
            </div>
            {member.phone && (
              <p className="flex items-center gap-1.5 text-ink-muted">
                <Phone className="size-3.5 shrink-0" aria-hidden="true" />
                {member.phone}
              </p>
            )}
            {member.email && (
              <p className="flex min-w-0 items-center gap-1.5 text-ink-muted">
                <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-all">{member.email}</span>
              </p>
            )}
            {note && (
              <p className="flex items-center gap-1.5 text-ink-muted">
                <Link2 className="size-3.5 shrink-0" aria-hidden="true" />
                {note}
              </p>
            )}
            {member.notes && (
              <p className="flex gap-1.5 text-ink">
                <StickyNote className="mt-0.5 size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                <span className="min-w-0 break-words whitespace-pre-line">{member.notes}</span>
              </p>
            )}
          </div>
          {canEdit && (
            <Button variant="secondary" size="sm" icon={Pencil} onClick={onEdit}>
              Edit
            </Button>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-3">
          <Figure label="Total contributed">{money(balance?.contributedPaise ?? contribution?.receivedPaise)}</Figure>
          <Figure label="Paid personally">{money(balance?.paidPaise)}</Figure>
        </dl>

        {contribution && (
          <section aria-label="Collection payments">
            <h3 className="mb-2 text-sm font-semibold text-ink">
              Collection payments{' '}
              <span className="font-normal text-ink-muted">
                · {money(contribution.receivedPaise)} of {money(contribution.expectedPaise)}
              </span>
            </h3>
            {!canSeeHistory ? (
              <p className="text-sm text-ink-muted">Only the organizer, admins and {member.display_name} see these.</p>
            ) : history.isPending ? (
              <SkeletonBlock lines={3} label="Loading collection payments" />
            ) : history.isError ? (
              <ErrorMessage
                title="Couldn't load the payments"
                error={history.error}
                onRetry={() => history.refetch()}
              />
            ) : history.data.payments.length === 0 ? (
              <p className="text-sm text-ink-muted">No collection payments yet.</p>
            ) : (
              <ul className="divide-y divide-line rounded-lg border border-line" aria-label="Collection payments">
                {history.data.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                    <span className="text-ink-muted">{formatDate(p.payment_date)}</span>
                    <span
                      className={`font-semibold tabular-nums ${p.status === 'reversed' ? 'text-ink-muted line-through' : 'text-ink'}`}
                    >
                      {money(p.amountPaise)}
                    </span>
                    <span className="text-ink-muted">
                      {PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method}
                    </span>
                    {p.status === 'reversed' && <Badge tone="pay">Reversed</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section aria-label="Personal expense payments">
          <h3 className="mb-2 text-sm font-semibold text-ink">Paid personally for expenses</h3>
          {personal.length === 0 ? (
            <p className="text-sm text-ink-muted">Nothing paid personally for approved expenses.</p>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line" aria-label="Personal expense payments">
              {personal.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate text-ink">{p.title}</span>
                  <span className="shrink-0 text-ink-muted">{formatDate(p.date)}</span>
                  <span className="shrink-0 font-semibold text-ink tabular-nums">{money(p.amountPaise)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  )
}
