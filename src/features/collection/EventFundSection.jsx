import {
  ArrowDownLeft,
  ArrowUpRight,
  History,
  Layers,
  PiggyBank,
  Receipt,
  Scale,
  SlidersHorizontal,
  Undo2,
  Wallet,
} from 'lucide-react'
import { useState } from 'react'
import { StatCard } from '@/components/cards/StatCard'
import { Button, ButtonLink } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { eventPath } from '@/config/navigation'
import { useEventMembership } from '@/context/eventMembershipContext'
import { AdjustmentModal, RefundModal } from '@/features/collection/CollectionModals'
import { collectionPermissions, fundReport } from '@/features/collection/collectionRules'
import { FundLedger } from '@/features/collection/FundLedger'
import { useCollection, useFundLedger } from '@/hooks/useCollection'
import { useBalances } from '@/hooks/useSettlements'
import { formatMoney } from '@/utils/money'

/**
 * The event fund (the Split page's "Event fund" view): the money collected for the group and where it went. Balance =
 * collections − reversals − fund-paid expenses − refunds ± adjustments, from
 * the fund ledger on the server; the statement shows how it adds up and the
 * ledger lists every transaction with a running balance. Organizers record
 * refunds and adjustments here.
 */
export function EventFundSection() {
  const membership = useEventMembership()
  const { event } = membership
  const collection = useCollection(event.id)
  const fund = collection.data?.fund ?? null
  const ledger = useFundLedger(event.id, { enabled: Boolean(fund) })
  const balances = useBalances(event.id)
  const [modal, setModal] = useState(null)
  const close = () => setModal(null)
  const currency = event.currency
  const money = (p) => formatMoney(p, currency)

  if (collection.isPending)
    return (
      <SkeletonBlock lines={6} label="Loading the event fund" className="rounded-xl border border-line bg-card p-4" />
    )
  if (collection.isError)
    return (
      <ErrorMessage
        title="Couldn't load the event fund"
        error={collection.error}
        onRetry={() => collection.refetch()}
        retrying={collection.isFetching}
      />
    )

  const { settings, members } = collection.data
  const can = collectionPermissions(membership, settings)
  if (!fund)
    return (
      <EmptyState
        icon={PiggyBank}
        title="No event fund yet"
        description={
          membership.role === 'organizer'
            ? 'The fund starts when you set up an initial collection: everyone’s advance contributions go into it, and it can pay for expenses.'
            : 'The organizer hasn’t set up an initial collection, so this event has no fund.'
        }
        action={
          can.configure && (
            <ButtonLink to={eventPath(event.id, 'settings#collection')} icon={SlidersHorizontal}>
              Set up the collection
            </ButtonLink>
          )
        }
      />
    )

  const statement = fundReport(fund)
  const netCollected = fund.collectedPaise - fund.reversedPaise

  return (
    <div className="space-y-6">
      {(can.refund || can.adjust) && (
        <div className="flex flex-wrap gap-2" data-print="hide">
          {can.refund && (
            <Button variant="secondary" icon={Undo2} onClick={() => setModal('refund')}>
              Record refund
            </Button>
          )}
          {can.adjust && (
            <Button variant="ghost" icon={SlidersHorizontal} onClick={() => setModal('adjust')}>
              Adjustment
            </Button>
          )}
        </div>
      )}

      <section
        aria-label="Fund summary"
        className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
      >
        <StatCard
          label="Current balance"
          icon={Layers}
          iconTone="accent"
          variant={fund.balancePaise < 0 ? 'tinted' : 'dark'}
          decorIcon={fund.balancePaise < 0 ? undefined : PiggyBank}
          tone={fund.balancePaise > 0 ? 'receive' : fund.balancePaise < 0 ? 'pay' : 'default'}
          value={money(fund.balancePaise)}
          hint="Available in the fund"
        />
        <StatCard
          label="Total collections"
          icon={Wallet}
          iconTone="receive"
          value={money(netCollected)}
          hint={fund.reversedPaise ? `${money(fund.reversedPaise)} reversed` : 'Received from participants'}
        />
        <StatCard
          label="Fund expenses"
          icon={Receipt}
          iconTone="pay"
          value={money(fund.spentPaise)}
          hint={
            fund.pendingSpendingPaise
              ? `${money(fund.pendingSpendingPaise)} waiting for approval`
              : 'Approved expenses paid from the fund'
          }
        />
        <StatCard
          label="Refunds"
          icon={ArrowUpRight}
          iconTone="pending"
          value={money(fund.refundedPaise + fund.carriedForwardPaise)}
          hint={
            fund.carriedForwardPaise ? `${money(fund.carriedForwardPaise)} carried forward` : 'Returned to participants'
          }
        />
        <StatCard
          label="Adjustments"
          icon={ArrowDownLeft}
          value={money(fund.adjustedInPaise - fund.adjustedOutPaise)}
          hint={`+${money(fund.adjustedInPaise)} in / −${money(fund.adjustedOutPaise)} out`}
        />
      </section>

      <Card>
        <CardHeader
          icon={Scale}
          title="How the balance adds up"
          description="From the fund’s ledger. Every figure is recorded on the server."
        />
        <dl className="divide-y divide-line border-t border-line">
          {statement.rows.map(([label, paise], index) => {
            const last = index === statement.rows.length - 1
            return (
              <div key={label} className="flex items-center justify-between gap-4 py-2">
                <dt className={last ? 'text-sm font-semibold text-ink' : 'text-sm text-ink-muted'}>{label}</dt>
                <dd className={last ? 'text-sm font-semibold text-ink tabular-nums' : 'text-sm text-ink tabular-nums'}>
                  {money(paise)}
                </dd>
              </div>
            )
          })}
        </dl>
        {statement.difference !== 0 && (
          <p role="alert" className="mt-3 text-sm text-pay">
            The parts differ from the recorded balance by {money(statement.difference)}. Check the ledger below.
          </p>
        )}
      </Card>

      <Card>
        <CardHeader
          icon={History}
          title="Transaction history"
          description={`${fund.transactionCount} ${fund.transactionCount === 1 ? 'transaction' : 'transactions'} in the order they were recorded, with the running balance.`}
        />
        <FundLedger ledger={ledger} currency={currency} />
      </Card>

      {modal === 'refund' && (
        <RefundModal
          eventId={event.id}
          balances={balances.data ?? []}
          fundPaise={fund.balancePaise}
          currency={currency}
          onClose={close}
        />
      )}
      {modal === 'adjust' && (
        <AdjustmentModal
          eventId={event.id}
          members={members}
          fundPaise={fund.balancePaise}
          currency={currency}
          onClose={close}
        />
      )}
    </div>
  )
}
