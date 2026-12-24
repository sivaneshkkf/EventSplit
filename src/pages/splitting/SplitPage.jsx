import {
  ArrowLeftRight,
  CheckCircle2,
  CircleAlert,
  ClipboardCheck,
  HandCoins,
  Info,
  Layers,
  PiggyBank,
  Receipt,
  Scale,
  Undo2,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button, ButtonLink } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { StatCard } from '@/components/cards/StatCard'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { ConfirmDialog } from '@/components/modals/ConfirmDialog'
import { Modal } from '@/components/modals/Modal'
import { eventPath } from '@/config/navigation'
import { useEventMembership } from '@/context/eventMembershipContext'
import { RefundModal } from '@/features/collection/CollectionModals'
import { EventFundSection } from '@/features/collection/EventFundSection'
import { ChildShares } from '@/features/expense-management/ChildShares'
import { ExpenseSplitList } from '@/features/expense-management/ExpenseSplitList'
import { LeftOutCard } from '@/features/expense-management/LeftOutCard'
import { expenseTotals, isManager } from '@/features/expense-management/expenseRules'
import { BalanceList } from '@/features/settlement-management/BalanceList'
import { RecordPaymentModal } from '@/features/settlement-management/RecordPaymentModal'
import { SettlementsSection } from '@/features/settlement-management/SettlementsSection'
import { SuggestionList } from '@/features/settlement-management/SuggestionList'
import { canRecordPayments, finalizeChecks, settlementPlan } from '@/features/settlement-management/settlementRules'
import { useCollection } from '@/hooks/useCollection'
import { useUpdateEventStatus } from '@/hooks/useEvents'
import { useExpenses } from '@/hooks/useExpenses'
import { useRoster } from '@/hooks/useMembers'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useBalances } from '@/hooks/useSettlements'
import { cn } from '@/utils/cn'
import { getErrorMessage } from '@/utils/errors'
import { formatMoney } from '@/utils/money'

/** The Split page's views (?view=…). Old /splits, /settlements and /fund links land on them. */
const SPLIT_VIEWS = [
  { key: 'summary', label: 'Summary' },
  { key: 'splits', label: 'Expense splits' },
  { key: 'payments', label: 'Payments' },
  { key: 'fund', label: 'Event fund' },
]

function ViewTabs({ view, onChange }) {
  return (
    <div
      role="tablist"
      aria-label="Split views"
      className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
      data-print="hide"
    >
      {SPLIT_VIEWS.map((v) => (
        <button
          key={v.key}
          type="button"
          role="tab"
          id={`split-tab-${v.key}`}
          aria-selected={view === v.key}
          aria-controls="split-view"
          onClick={() => onChange(v.key)}
          className={cn(
            'min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors',
            view === v.key
              ? 'border-brand-strong bg-brand-strong text-white'
              : 'border-line bg-card text-ink-muted hover:text-ink',
          )}
        >
          {v.label}
        </button>
      ))}
    </div>
  )
}

/** Organizer review before the event is marked completed. */
function FinalizeModal({ event, review, onClose }) {
  const updateStatus = useUpdateEventStatus(event.id)
  const [confirming, setConfirming] = useState(false)
  const completed = event.status === 'completed'

  function complete() {
    updateStatus.mutate('completed', {
      onSuccess: () => {
        toast.success(`${event.name} is completed.`)
        setConfirming(false)
        onClose()
      },
      onError: (error) => {
        setConfirming(false)
        toast.error(getErrorMessage(error))
      },
    })
  }

  return (
    <>
      <Modal
        open={!confirming}
        onClose={onClose}
        title="Review and finalize"
        description="Check everything is settled before marking the event completed."
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            {!completed && (
              <Button icon={ClipboardCheck} disabled={!review.ready} onClick={() => setConfirming(true)}>
                Mark event completed
              </Button>
            )}
          </>
        }
      >
        <ul className="space-y-3" aria-label="Final checks">
          {review.checks.map((c) => (
            <li key={c.key} className="flex gap-3">
              {c.ok ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-receive" aria-hidden="true" />
              ) : (
                <CircleAlert className="mt-0.5 size-5 shrink-0 text-pending" aria-hidden="true" />
              )}
              <div className="min-w-0 text-sm">
                <p className="font-medium text-ink">
                  <span className="sr-only">{c.ok ? 'Done: ' : 'Still open: '}</span>
                  {c.label}
                </p>
                {c.detail && <p className="text-ink-muted">{c.detail}</p>}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-ink-muted">
          {completed
            ? 'This event is already completed. The organizer can reopen it from Event settings.'
            : review.ready
              ? 'Everything is settled. Completing locks the collection; you can reopen the event from Event settings.'
              : 'Resolve the open items first. The event can be completed once everything is settled.'}
        </p>
      </Modal>
      <ConfirmDialog
        open={confirming}
        title={`Mark ${event.name} completed?`}
        message="Everyone will see it as completed and no more collection payments can be recorded. You can reopen it from Event settings."
        confirmLabel="Mark completed"
        tone="primary"
        pending={updateStatus.isPending}
        onConfirm={complete}
        onCancel={() => setConfirming(false)}
      />
    </>
  )
}

function SummaryView({ membership, balances, expenses, collection, onRecord }) {
  const { event } = membership
  const [refunding, setRefunding] = useState(null)
  const roster = useRoster(event.id)
  const fund = collection.data?.fund ?? null
  const fundPaise = fund?.balancePaise ?? 0
  const money = (paise) => formatMoney(paise, event.currency)
  const rows = balances.data ?? []
  const nameOf = (id) => rows.find((b) => b.memberId === id)?.name ?? 'Someone'
  const plan = settlementPlan(rows, fundPaise)
  const totals = expenseTotals(expenses.data)
  const review = finalizeChecks({ balances: rows, fundPaise: fund ? fundPaise : null, expenseTotals: totals, money })
  const canRefund = membership.role === 'organizer' && !['completed', 'archived'].includes(event.status)
  const canRecord = canRecordPayments(membership)
  const manager = isManager(membership.role)
  const open = review.checks.filter((c) => !c.ok)

  if (balances.isPending || expenses.isPending)
    return (
      <Card>
        <SkeletonBlock lines={6} label="Loading the split" />
      </Card>
    )
  if (balances.isError || expenses.isError) {
    const failed = balances.isError ? balances : expenses
    return (
      <ErrorMessage
        title="Couldn't load the split"
        error={failed.error}
        onRetry={() => failed.refetch()}
        retrying={failed.isFetching}
      />
    )
  }
  if (rows.length <= 1 && totals.approvedPaise === 0)
    return (
      <EmptyState
        icon={Scale}
        title="Nothing to split yet"
        description="Add participants and expenses to calculate the split."
        action={
          <ButtonLink to={eventPath(event.id, rows.length <= 1 ? 'participants' : 'expenses')}>
            {rows.length <= 1 ? 'Add participants' : 'Add an expense'}
          </ButtonLink>
        }
      />
    )

  return (
    <div className="space-y-5">
      <section aria-label="Split totals" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard
          label="Total expenses"
          icon={Receipt}
          value={money(totals.approvedPaise)}
          hint={totals.pendingCount ? `${totals.pendingCount} more waiting for approval` : 'Approved expenses'}
        />
        <StatCard
          label="Shares allocated"
          icon={Scale}
          value={money(review.sharesPaise)}
          hint={review.sharesPaise === totals.approvedPaise ? 'Matches the expenses' : 'Differs from the expenses'}
          tone={review.sharesPaise === totals.approvedPaise ? 'default' : 'pay'}
        />
        <StatCard
          label="Remaining fund"
          icon={Layers}
          variant="dark"
          decorIcon={PiggyBank}
          value={fund ? money(fundPaise) : '—'}
          hint={fund ? (fundPaise ? 'To refund' : 'Nothing left') : 'No event fund'}
          className="col-span-2 lg:col-span-1"
        />
      </section>

      <LeftOutCard membership={membership} roster={roster.data} expenses={expenses.data} keepNoShare />
      <ChildShares membership={membership} roster={roster.data} expenses={expenses.data} />

      {open.length > 0 && (
        <Card className="border-pending/40">
          <CardHeader
            icon={CircleAlert}
            title="Still to resolve"
            description="The split is final once these are done."
          />
          <ul className="space-y-2 text-sm" aria-label="Unresolved items">
            {open.map((c) => (
              <li key={c.key} className="flex gap-2">
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-pending" aria-hidden="true" />
                <span className="text-ink">{c.detail ?? c.label}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader
          icon={Users}
          title="Each participant"
          description={
            fund
              ? 'Net = contributed + paid personally − share − refunds received ± payments confirmed.'
              : 'Net = paid personally − share ± payments confirmed.'
          }
        />
        <BalanceList balances={rows} currency={event.currency} meId={membership.id} showContributed={Boolean(fund)} />
        <p className="mt-4 flex gap-2 text-xs text-ink-muted">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          “Gets back”: is owed money. “Owes”: has money to pay. “No share”: isn’t in any approved expense.{' '}
          {fund ? `All nets add up to what the event fund holds (${money(fundPaise)}).` : 'All nets add up to zero.'}
        </p>
      </Card>

      {fund && (
        <Card>
          <CardHeader
            icon={Undo2}
            title="Refunds from the event fund"
            description={`The fund holds ${money(fundPaise)}. It pays back the people owed most; everyone else settles below.`}
          />
          {plan.refunds.length ? (
            <ul className="space-y-2" aria-label="Recommended refunds">
              {plan.refunds.map((r) => (
                <li
                  key={r.toMemberId}
                  className={cn(
                    'flex flex-wrap items-center gap-3 rounded-lg border p-3',
                    r.toMemberId === membership.id ? 'border-brand/40 bg-brand/5' : 'border-line',
                  )}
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
          icon={ArrowLeftRight}
          title="Who pays whom"
          description="The fewest payments that settle everyone. Payments waiting for confirmation are already counted."
        />
        {plan.transfers.length ? (
          <SuggestionList
            suggestions={plan.transfers}
            currency={event.currency}
            nameOf={nameOf}
            meId={membership.id}
            canRecord={(s) => canRecord && (manager || [s.fromMemberId, s.toMemberId].includes(membership.id))}
            onRecord={(s) =>
              onRecord({ fromMemberId: s.fromMemberId, toMemberId: s.toMemberId, amountPaise: s.amountPaise })
            }
          />
        ) : (
          <p className="flex items-center gap-2 text-sm text-ink">
            <CheckCircle2 className="size-5 text-receive" aria-hidden="true" />
            {review.waitingPaise
              ? 'Everything is settled once the waiting payments are confirmed.'
              : plan.refunds.length
                ? 'Nothing to pay between members: the fund refunds cover it.'
                : 'Everyone is settled up.'}
          </p>
        )}
      </Card>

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
    </div>
  )
}

/**
 * Split (/events/:eventId/split; mobile-first spec §12): the final step of the
 * workflow. Summary: total expenses, shares allocated, the remaining fund, each
 * participant's contributed / paid personally / share / net, fund refunds and
 * who pays whom, and the organizer's review before finalizing. Expense splits:
 * the only place a split is chosen or changed. Payments: settlements between
 * members. Event fund: the ledger, refunds and adjustments.
 * The event fund is a separate counterparty: balances add up to what it holds.
 */
export default function SplitPage() {
  const membership = useEventMembership()
  const { event } = membership
  usePageTitle(`Split · ${event.name}`)
  const [params, setParams] = useSearchParams()
  const requested = params.get('view')
  const view = SPLIT_VIEWS.some((v) => v.key === requested) ? requested : params.has('expense') ? 'splits' : 'summary'
  const balances = useBalances(event.id)
  const expenses = useExpenses(event.id)
  const collection = useCollection(event.id)
  const [recording, setRecording] = useState(null)
  const [finalizing, setFinalizing] = useState(false)
  const fund = collection.data?.fund ?? null
  const totals = expenseTotals(expenses.data)
  const review = finalizeChecks({
    balances: balances.data,
    fundPaise: fund ? fund.balancePaise : null,
    expenseTotals: totals,
    money: (p) => formatMoney(p, event.currency),
  })
  const canRecord = canRecordPayments(membership) && balances.isSuccess
  const loaded = balances.isSuccess && expenses.isSuccess

  function changeView(key) {
    setParams(key === 'summary' ? {} : { view: key }, { replace: true })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ViewTabs view={view} onChange={changeView} />
        <div className="flex flex-wrap gap-2" data-print="hide">
          {view === 'summary' && canRecord && (balances.data ?? []).some((b) => b.netPaise !== 0) && (
            <Button variant="secondary" icon={HandCoins} onClick={() => setRecording({})}>
              Record a payment
            </Button>
          )}
          {view === 'summary' && membership.role === 'organizer' && loaded && (
            <Button icon={ClipboardCheck} onClick={() => setFinalizing(true)}>
              Review and finalize
            </Button>
          )}
        </div>
      </div>

      <div id="split-view" role="tabpanel" aria-labelledby={`split-tab-${view}`}>
        {view === 'summary' && (
          <SummaryView
            membership={membership}
            balances={balances}
            expenses={expenses}
            collection={collection}
            onRecord={setRecording}
          />
        )}
        {view === 'splits' && <ExpenseSplitList membership={membership} />}
        {view === 'payments' && <SettlementsSection />}
        {view === 'fund' && <EventFundSection />}
      </div>

      {recording && (
        <RecordPaymentModal
          eventId={event.id}
          me={membership}
          balances={balances.data ?? []}
          currency={event.currency}
          initial={recording}
          onClose={() => setRecording(null)}
        />
      )}
      {finalizing && <FinalizeModal event={event} review={review} onClose={() => setFinalizing(false)} />}
    </div>
  )
}
