import {
  ArrowRight,
  CalendarDays,
  Calculator,
  Hourglass,
  MapPin,
  PiggyBank,
  Plus,
  Receipt,
  Tag,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { useState } from 'react'
import { StatCard } from '@/components/cards/StatCard'
import { Button, ButtonLink } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { EventCover } from '@/components/common/EventCover'
import { StatusBadge } from '@/components/common/StatusBadge'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { eventTypeLabel } from '@/config/constants'
import { eventPath } from '@/config/navigation'
import { useEventMembership } from '@/context/eventMembershipContext'
import { RecordCollectionModal } from '@/features/collection/CollectionModals'
import { CollectionProgress } from '@/features/collection/CollectionProgress'
import { collectionPermissions, collectionSummary } from '@/features/collection/collectionRules'
import { canAddExpenses, expenseTotals } from '@/features/expense-management/expenseRules'
import { canManageMembers, splitRoster } from '@/features/participant-management/memberRules'
import { useCollection } from '@/hooks/useCollection'
import { useCoverUrls } from '@/hooks/useEvents'
import { useExpenses } from '@/hooks/useExpenses'
import { useRoster } from '@/hooks/useMembers'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatDateRange } from '@/utils/dates'
import { formatMoney } from '@/utils/money'

/** The overview's empty-state lines (mobile-first spec §13), word for word. */
const OVERVIEW_EMPTY = {
  participants: 'Add participants to get started.',
  collections: 'No collection payments recorded yet.',
  expenses: 'No expenses recorded yet.',
  split: 'Add participants and expenses to calculate the split.',
}

function EventHeader({ event, participantCount }) {
  const covers = useCoverUrls(event.cover_image ? [event.cover_image] : [])
  const dates = formatDateRange(event.start_date, event.end_date)
  return (
    <header className="relative isolate flex items-center gap-4 overflow-hidden rounded-2xl bg-gradient-dark p-4 text-white shadow-md sm:p-6">
      <div
        className="pointer-events-none absolute -top-20 -right-16 -z-10 size-60 rounded-full bg-steel-blue/35 blur-3xl"
        aria-hidden="true"
      />
      <EventCover
        src={event.cover_image ? covers.data?.[event.cover_image] : null}
        eventType={event.event_type}
        className="size-16 shrink-0 rounded-xl ring-2 ring-white/15 sm:size-20"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="min-w-0 text-lg font-bold tracking-tight break-words sm:text-2xl">{event.name}</h1>
          <span className="rounded-full bg-white shadow-xs">
            <StatusBadge kind="event" status={event.status} />
          </span>
        </div>
        <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-light-grey [&_svg]:text-cool-grey">
          <li className="flex items-center gap-1.5">
            <Tag className="size-4" aria-hidden="true" />
            {eventTypeLabel(event.event_type)}
          </li>
          {dates && (
            <li className="flex items-center gap-1.5">
              <CalendarDays className="size-4" aria-hidden="true" />
              {dates}
            </li>
          )}
          {event.location && (
            <li className="flex min-w-0 items-center gap-1.5">
              <MapPin className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{event.location}</span>
            </li>
          )}
          {typeof participantCount === 'number' && (
            <li className="flex items-center gap-1.5">
              <Users className="size-4" aria-hidden="true" />
              {participantCount} {participantCount === 1 ? 'participant' : 'participants'}
            </li>
          )}
        </ul>
      </div>
    </header>
  )
}

/**
 * Event overview (/events/:eventId/overview; mobile-first spec §13): the
 * event's name, dates and participants, five figures (participants,
 * collected, pending, expenses, remaining fund), the shortcuts Add
 * Participant / Record Collection / Add Expense, and what to do next. No
 * charts or reports: those are under Reports in the event menu.
 */
export default function EventOverviewPage() {
  const membership = useEventMembership()
  const { event } = membership
  usePageTitle(event.name)
  const roster = useRoster(event.id)
  const collection = useCollection(event.id)
  const expenses = useExpenses(event.id)
  const [recording, setRecording] = useState(false)

  const money = (p) => formatMoney(p ?? 0, event.currency)
  const participants = roster.data ? splitRoster(roster.data).current.length : null
  const settings = collection.data?.settings ?? null
  const fund = collection.data?.fund ?? null
  const hasCollection = Boolean(settings?.enabled)
  const c = collection.data ? collectionSummary(collection.data.members) : null
  const totals = expenses.data ? expenseTotals(expenses.data) : null
  const canCollect = collectionPermissions(membership, settings).record && hasCollection
  const canAddPeople = canManageMembers(membership.role)
  const canExpense = canAddExpenses(membership)

  const shortcuts = [
    canAddPeople && (
      <ButtonLink key="member" to={`${eventPath(event.id, 'participants')}?add=1`} variant="secondary" icon={UserPlus}>
        Add Participant
      </ButtonLink>
    ),
    canCollect && (
      <Button key="collect" variant="secondary" icon={Wallet} onClick={() => setRecording(true)}>
        Record Collection
      </Button>
    ),
    canExpense && (
      <ButtonLink key="expense" to={eventPath(event.id, 'expenses/create')} icon={Plus}>
        Add Expense
      </ButtonLink>
    ),
  ].filter(Boolean)

  // What's left to do, in workflow order (spec §2): the empty-state lines.
  const steps = []
  if (participants !== null && participants <= 1)
    steps.push({ key: 'participants', text: OVERVIEW_EMPTY.participants, to: 'participants' })
  if (hasCollection && c && c.receivedPaise === 0)
    steps.push({ key: 'collections', text: OVERVIEW_EMPTY.collections, to: 'collections' })
  if (expenses.data && expenses.data.length === 0)
    steps.push({ key: 'expenses', text: OVERVIEW_EMPTY.expenses, to: 'expenses' })
  if ((participants !== null && participants <= 1) || (expenses.data && expenses.data.length === 0))
    steps.push({ key: 'split', text: OVERVIEW_EMPTY.split, to: 'split' })

  const failed = [roster, collection, expenses].find((q) => q.isError)

  return (
    <div className="space-y-5">
      <EventHeader event={event} participantCount={participants ?? undefined} />

      {shortcuts.length > 0 && (
        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3" data-print="hide">
          {shortcuts}
        </div>
      )}

      {failed && (
        <ErrorMessage
          title="Couldn't load the overview"
          error={failed.error}
          onRetry={() => failed.refetch()}
          retrying={failed.isFetching}
        />
      )}

      <section aria-label="Event figures" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard
          label="Participants"
          icon={Users}
          loading={roster.isPending}
          value={participants ?? '—'}
          hint={participants !== null && participants <= 1 ? 'Only you so far' : 'In this event'}
        />
        <StatCard
          label="Collected"
          icon={Wallet}
          tone={hasCollection && c?.receivedPaise ? 'receive' : 'default'}
          loading={collection.isPending}
          value={hasCollection ? money(c?.receivedPaise) : '—'}
          hint={hasCollection ? `of ${money(c?.expectedPaise)} expected` : 'No collection set up'}
        />
        <StatCard
          label="Pending"
          icon={Hourglass}
          tone={hasCollection && c?.remainingPaise ? 'pending' : 'default'}
          loading={collection.isPending}
          value={hasCollection ? money(c?.remainingPaise) : '—'}
          hint={hasCollection ? 'Still to collect' : 'No collection set up'}
        />
        <StatCard
          label="Expenses"
          icon={Receipt}
          loading={expenses.isPending}
          value={totals ? money(totals.approvedPaise) : '—'}
          hint={
            totals?.pendingCount
              ? `${totals.pendingCount} waiting for approval`
              : `${expenses.data?.length ?? 0} recorded`
          }
        />
        <StatCard
          label="Remaining fund"
          icon={PiggyBank}
          loading={collection.isPending}
          value={fund ? money(fund.balancePaise) : '—'}
          hint={fund ? 'In the event fund' : 'No event fund'}
          className="col-span-2 lg:col-span-1"
        />
      </section>

      {hasCollection && c && c.expectedPaise > 0 && <CollectionProgress summary={c} money={money} />}

      <Card>
        <CardHeader title={steps.length ? 'Next steps' : 'All set'} />
        {steps.length ? (
          <ul className="divide-y divide-line" aria-label="Next steps">
            {steps.map((step) => (
              <li key={step.key}>
                <ButtonLink
                  to={eventPath(event.id, step.to)}
                  variant="ghost"
                  className="h-auto min-h-12 w-full justify-between px-1 text-left font-normal text-ink"
                >
                  <span>{step.text}</span>
                  <ArrowRight className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
                </ButtonLink>
              </li>
            ))}
          </ul>
        ) : (
          <ButtonLink to={eventPath(event.id, 'split')} variant="secondary" icon={Calculator}>
            Review the split
          </ButtonLink>
        )}
      </Card>

      {recording && collection.data && (
        <RecordCollectionModal
          eventId={event.id}
          members={collection.data.members}
          currency={event.currency}
          onClose={() => setRecording(false)}
        />
      )}
    </div>
  )
}
