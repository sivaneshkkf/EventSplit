import { CheckCircle2, Clock, HandCoins, Info, PiggyBank, Scale, Undo2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Button, ButtonLink } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { StatCard } from '@/components/cards/StatCard'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { useEventMembership } from '@/context/eventMembershipContext'
import { ExpenseSplitList } from '@/features/expense-management/ExpenseSplitList'
import { isManager } from '@/features/expense-management/expenseRules'
import { RefundModal } from '@/features/collection/CollectionModals'
import { BalanceAmount } from '@/features/settlement-management/BalanceAmount'
import { BalanceList } from '@/features/settlement-management/BalanceList'
import { RecordPaymentModal } from '@/features/settlement-management/RecordPaymentModal'
import { SuggestionList } from '@/features/settlement-management/SuggestionList'
import { canRecordPayments, settlementPlan } from '@/features/settlement-management/settlementRules'
import { useCollection } from '@/hooks/useCollection'
import { useBalances } from '@/hooks/useSettlements'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatMoney } from '@/utils/money'

/**
 * Split Management: how each expense is split (the only place a split is
 * chosen or changed; ExpenseSplitList), then balances (spec §8) and who pays whom (spec §9.1). Every member sees every
 * balance: everyone can already see every expense, so nothing new is revealed
 * (README, "Decisions"). Only approved expenses and confirmed payments count.
 * With an initial collection the event fund is a counterparty: balances add
 * up to what it holds, it refunds the people owed most first, and members
 * settle the rest between themselves (INITIAL_COLLECTION_SPEC §10).
 */
export default function BalancesPage() {
  const membership = useEventMembership()
  const { event } = membership
  usePageTitle(`Split Management · ${event.name}`)
  const balances = useBalances(event.id)
  const [recording, setRecording] = useState(null)
  const [refunding, setRefunding] = useState(null)
  const collection = useCollection(event.id)
  const fund = collection.data?.fund ?? null
  const fundPaise = fund?.balancePaise ?? 0

  const rows = balances.data ?? []
  const me = rows.find((b) => b.memberId === membership.id)
  const nameOf = (id) => rows.find((b) => b.memberId === id)?.name ?? 'Someone'
  const plan = settlementPlan(rows, fundPaise)
  const suggestions = plan.transfers
  const canRefund = membership.role === 'organizer' && !['completed', 'archived'].includes(event.status)
  const totalPaise = rows.reduce((sum, b) => sum + b.sharePaise, 0)
  const pendingPaise = rows.reduce((sum, b) => sum + b.pendingOutPaise, 0)
  const canRecord = canRecordPayments(membership)
  const manager = isManager(membership.role)
  const money = (paise) => (balances.isSuccess ? formatMoney(paise, event.currency) : '—')

  return (
    <div className="space-y-5">
      <ExpenseSplitList membership={membership} />

      <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
        <div>
          <h2 className="text-base font-semibold text-ink">Balances</h2>
          <p className="text-sm text-ink-muted">Approved expenses and confirmed payments only.</p>
        </div>
        {canRecord && rows.some((b) => b.netPaise !== 0) && (
          <Button icon={HandCoins} onClick={() => setRecording({})}>
            Record a payment
          </Button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Your balance"
          icon={Scale}
          loading={balances.isPending}
          value={me ? <BalanceAmount paise={me.netPaise} currency={event.currency} className="font-semibold" /> : '—'}
          hint={
            me
              ? me.netPaise > 0
                ? 'You should get this back'
                : me.netPaise < 0
                  ? 'You owe this in total'
                  : 'Nothing owed either way'
              : balances.isSuccess
                ? 'You have no balance here'
                : null
          }
        />
        <StatCard
          label="Total spent"
          icon={Wallet}
          loading={balances.isPending}
          value={money(totalPaise)}
          hint={balances.isSuccess ? 'Approved expenses' : null}
        />
        <StatCard
          label="Waiting for confirmation"
          icon={Clock}
          tone={pendingPaise ? 'pending' : 'default'}
          loading={balances.isPending}
          value={money(pendingPaise)}
          hint={!balances.isSuccess ? null : pendingPaise ? 'Marked as paid, not confirmed yet' : 'Nothing waiting'}
        />
      </div>

      {balances.isPending ? (
        <Card>
          <SkeletonBlock lines={6} label="Loading balances" />
        </Card>
      ) : balances.isError ? (
        <ErrorMessage
          title="Couldn't load balances"
          error={balances.error}
          onRetry={() => balances.refetch()}
          retrying={balances.isFetching}
        />
      ) : totalPaise === 0 && fundPaise === 0 && rows.every((b) => b.netPaise === 0 && b.pendingOutPaise === 0) ? (
        <EmptyState
          icon={Scale}
          title="No balances yet"
          description="Balances appear once expenses are approved. Add what was spent and who paid."
          action={<ButtonLink to={`/events/${event.id}/expenses`}>Go to expenses</ButtonLink>}
        />
      ) : (
        <>
          {fund && (
            <Card>
              <CardHeader
                title="Refunds from the event fund"
                description={`The fund holds ${money(fundPaise)}. Once spending is done it pays back the people owed most; everyone else settles below.`}
              />
              {plan.refunds.length ? (
                <ul className="space-y-2" aria-label="Recommended refunds">
                  {plan.refunds.map((r) => (
                    <li
                      key={r.toMemberId}
                      className={`flex flex-wrap items-center gap-3 rounded-lg border p-3 ${r.toMemberId === membership.id ? 'border-brand/40 bg-brand/5' : 'border-line'}`}
                    >
                      <PiggyBank className="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
                      <p className="min-w-0 flex-1 text-sm text-ink">
                        Event fund refunds {r.toMemberId === membership.id ? 'you' : nameOf(r.toMemberId)}
                      </p>
                      <span className="text-sm font-semibold text-ink tabular-nums">{money(r.amountPaise)}</span>
                      {canRefund && (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={Undo2}
                          onClick={() => setRefunding({ memberId: r.toMemberId, amountPaise: r.amountPaise })}
                        >
                          Record refund
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex items-center gap-2 text-sm text-ink">
                  <CheckCircle2 className="size-5 text-receive" aria-hidden="true" />
                  {fundPaise ? 'Nobody is owed a refund right now.' : 'The event fund is empty: nothing to refund.'}
                </p>
              )}
              {plan.unbalancedPaise !== 0 && (
                <p className="mt-3 text-sm text-pay" role="alert">
                  The balances don’t match the fund by {money(Math.abs(plan.unbalancedPaise))}. Reload the page; if it
                  stays, check the fund ledger.
                </p>
              )}
            </Card>
          )}
          <Card>
            <CardHeader
              title="Who pays whom"
              description="The fewest payments that settle everyone. Payments waiting for confirmation are already counted."
            />
            {suggestions.length ? (
              <SuggestionList
                suggestions={suggestions}
                currency={event.currency}
                nameOf={nameOf}
                meId={membership.id}
                canRecord={(s) => canRecord && (manager || [s.fromMemberId, s.toMemberId].includes(membership.id))}
                onRecord={(s) =>
                  setRecording({ fromMemberId: s.fromMemberId, toMemberId: s.toMemberId, amountPaise: s.amountPaise })
                }
              />
            ) : (
              <p className="flex items-center gap-2 text-sm text-ink">
                <CheckCircle2 className="size-5 text-receive" aria-hidden="true" />
                {pendingPaise
                  ? 'Everything is settled once the waiting payments are confirmed.'
                  : 'Everyone is settled up.'}
              </p>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Everyone’s balance"
              description={
                fund
                  ? 'Contributed, minus refunds, plus paid personally, minus share, plus or minus payments confirmed.'
                  : 'Paid minus share, plus or minus payments confirmed.'
              }
            />
            <BalanceList balances={rows} currency={event.currency} meId={membership.id} />
            <p className="mt-4 flex gap-2 text-xs text-ink-muted">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              Positive: should get money back. Negative: owes money.{' '}
              {fund
                ? `All balances add up to what the event fund holds (${money(fundPaise)}).`
                : 'All balances add up to zero.'}
            </p>
          </Card>
        </>
      )}

      {refunding && (
        <RefundModal
          eventId={event.id}
          balances={rows}
          fundPaise={fundPaise}
          currency={event.currency}
          initial={refunding}
          onClose={() => setRefunding(null)}
        />
      )}
      {recording && (
        <RecordPaymentModal
          eventId={event.id}
          me={membership}
          balances={rows}
          currency={event.currency}
          initial={recording}
          onClose={() => setRecording(null)}
        />
      )}
    </div>
  )
}
