import { BellRing, HandCoins } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button, ButtonLink } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { Skeleton } from '@/components/feedback/Skeleton'
import { SelectField } from '@/components/forms/SelectField'
import { SwitchField } from '@/components/forms/SwitchField'
import { ConfirmDialog } from '@/components/modals/ConfirmDialog'
import { useEventMembership } from '@/context/eventMembershipContext'
import { AttachProofModal } from '@/features/settlement-management/AttachProofModal'
import { ReasonModal } from '@/features/settlement-management/ReasonModal'
import { RecordPaymentModal } from '@/features/settlement-management/RecordPaymentModal'
import { SettlementRow } from '@/features/settlement-management/SettlementRow'
import {
  awaitingMyReview,
  balancesById,
  canRecordPayments,
  filterSettlements,
  SETTLEMENT_FILTERS,
  settlementPermissions,
} from '@/features/settlement-management/settlementRules'
import { useRoster } from '@/hooks/useMembers'
import { usePageTitle } from '@/hooks/usePageTitle'
import {
  useBalances,
  useCancelSettlement,
  useConfirmSettlement,
  useProofUrls,
  useRejectSettlement,
  useSettlements,
} from '@/hooks/useSettlements'
import { getErrorMessage } from '@/utils/errors'
import { formatAmount } from '@/utils/money'

function ListSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">Loading payments</span>
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  )
}

/**
 * Settlements (spec §9.2–§9.4): record a payment, confirm or reject one sent
 * to you, cancel one recorded by mistake, and the full payment history.
 * Confirmation and rejection belong to the receiver; the organizer or an
 * admin stands in only for people who have no account in the event.
 */
export default function SettlementsPage() {
  const membership = useEventMembership()
  const { event } = membership
  usePageTitle(`Settlements · ${event.name}`)
  const [searchParams] = useSearchParams()
  const settlements = useSettlements(event.id)
  const balances = useBalances(event.id)
  const roster = useRoster(event.id)
  const confirm = useConfirmSettlement()
  const reject = useRejectSettlement()
  const cancel = useCancelSettlement()
  const [filters, setFilters] = useState(() => ({
    status: SETTLEMENT_FILTERS.some((f) => f.value === searchParams.get('status')) ? searchParams.get('status') : '',
    mine: false,
  }))
  const [recording, setRecording] = useState(false)
  const [dialog, setDialog] = useState(null) // { kind: 'confirm'|'reject'|'cancel'|'proof', settlement }

  const names = new Map((roster.data ?? []).map((m) => [m.id, m.display_name]))
  const nameOf = (id) => names.get(id) ?? balancesById(balances.data).get(id)?.name ?? 'Someone'
  const byId = balancesById(balances.data)
  const actionsFor = (s) =>
    settlementPermissions(membership, s, { receiverHasAccount: byId.get(s.to_member_id)?.hasAccount ?? true })
  const all = settlements.data ?? []
  const waiting = awaitingMyReview(all, membership, balances.data)
  const visible = filterSettlements(all, filters, membership.id)
  const proofUrls = useProofUrls(all.map((s) => s.proof_path))
  const canRecord = canRecordPayments(membership) && balances.isSuccess
  const summary = (s) =>
    `${formatAmount(s.amount, event.currency)} from ${nameOf(s.from_member_id)} to ${nameOf(s.to_member_id)}`
  const close = () => setDialog(null)
  const busyId = confirm.isPending ? confirm.variables : null

  function onAction(kind, settlement) {
    setDialog({ kind, settlement })
  }

  function runConfirm() {
    const { settlement } = dialog
    confirm.mutate(settlement.id, {
      onSuccess: () => {
        toast.success(`Confirmed ${summary(settlement)}.`)
        close()
      },
      onError: (error) => toast.error(getErrorMessage(error, 'Couldn’t confirm the payment.')),
    })
  }

  function runReason(reason) {
    const { kind, settlement } = dialog
    const mutation = kind === 'reject' ? reject : cancel
    mutation.mutate(
      { settlementId: settlement.id, reason },
      {
        onSuccess: () => {
          toast.success(kind === 'reject' ? 'Payment rejected. The payer has been told.' : 'Payment cancelled.')
          close()
        },
        onError: (error) => toast.error(getErrorMessage(error, `Couldn’t ${kind} the payment.`)),
      },
    )
  }

  const row = (s) => (
    <SettlementRow
      key={s.id}
      settlement={s}
      currency={event.currency}
      nameOf={nameOf}
      meId={membership.id}
      actions={actionsFor(s)}
      proofUrl={proofUrls.data?.[s.proof_path]}
      busy={busyId === s.id}
      onAction={onAction}
    />
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Settlements</h2>
          <p className="text-sm text-ink-muted">Payments between members, and who has confirmed them.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink variant="secondary" to={`/events/${event.id}/splits`}>
            See balances
          </ButtonLink>
          {canRecord && (
            <Button icon={HandCoins} onClick={() => setRecording(true)}>
              Record a payment
            </Button>
          )}
        </div>
      </div>

      {waiting.length > 0 && (
        <Card className="border-pending/40 bg-pending/5">
          <CardHeader
            title={`Waiting for you to confirm (${waiting.length})`}
            description="Confirm only once the money has actually reached the person receiving it."
            action={<BellRing className="size-5 text-pending" aria-hidden="true" />}
          />
          <ul className="space-y-3" aria-label="Payments waiting for your confirmation">
            {waiting.map(row)}
          </ul>
        </Card>
      )}

      {settlements.isPending ? (
        <ListSkeleton />
      ) : settlements.isError ? (
        <ErrorMessage
          title="Couldn't load payments"
          error={settlements.error}
          onRetry={() => settlements.refetch()}
          retrying={settlements.isFetching}
        />
      ) : all.length === 0 ? (
        <EmptyState
          icon={HandCoins}
          title="No payments yet"
          description="When someone pays back what they owe, record it here. The person receiving it confirms, and balances update."
          action={
            canRecord && (
              <Button icon={HandCoins} onClick={() => setRecording(true)}>
                Record a payment
              </Button>
            )
          }
        />
      ) : (
        <Card>
          <CardHeader title="Payment history" />
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <SelectField
              label="Show"
              options={SETTLEMENT_FILTERS.filter((f) => f.value)}
              placeholder="All payments"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
              className="sm:w-64"
            />
            <SwitchField
              label="Only my payments"
              checked={filters.mine}
              onChange={(e) => setFilters((f) => ({ ...f, mine: e.target.checked }))}
            />
          </div>
          {visible.length ? (
            <ul className="space-y-3" aria-label="Payments">
              {visible.map(row)}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">No payments match.</p>
          )}
        </Card>
      )}

      {recording && (
        <RecordPaymentModal
          eventId={event.id}
          me={membership}
          balances={balances.data}
          currency={event.currency}
          onClose={() => setRecording(false)}
        />
      )}
      <ConfirmDialog
        open={dialog?.kind === 'confirm'}
        title="Confirm you received it?"
        message={
          dialog?.kind === 'confirm'
            ? `${summary(dialog.settlement)}. Confirm only if the money has reached ${dialog.settlement.to_member_id === membership.id ? 'you' : nameOf(dialog.settlement.to_member_id)}. Balances update straight away, and this can’t be undone.`
            : ''
        }
        confirmLabel="Confirm received"
        pending={confirm.isPending}
        onConfirm={runConfirm}
        onCancel={close}
      />
      {(dialog?.kind === 'reject' || dialog?.kind === 'cancel') && (
        <ReasonModal
          kind={dialog.kind}
          summary={summary(dialog.settlement)}
          pending={reject.isPending || cancel.isPending}
          onConfirm={runReason}
          onClose={close}
        />
      )}
      {dialog?.kind === 'proof' && (
        <AttachProofModal
          eventId={event.id}
          settlement={dialog.settlement}
          summary={summary(dialog.settlement)}
          onClose={close}
        />
      )}
    </div>
  )
}
