import {
  ArrowRight,
  CalendarDays,
  Calculator,
  ChartColumnBig,
  Hourglass,
  Layers,
  ListChecks,
  MapPin,
  PiggyBank,
  Plus,
  ReceiptText,
  Tag,
  UserPlus,
  Users,
  Wallet,
  Zap,
} from 'lucide-react'
import { useState } from 'react'
import { StatCard } from '@/components/cards/StatCard'
import { ActionTile } from '@/components/common/ActionTile'
import { ButtonLink } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { EventCover } from '@/components/common/EventCover'
import { SectionHeading } from '@/components/common/SectionHeading'
import { StatusBadge } from '@/components/common/StatusBadge'
import { SurfaceWaves } from '@/components/common/SurfaceWaves'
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
import { cn } from '@/utils/cn'
import { formatDateRange } from '@/utils/dates'
import { formatMoney } from '@/utils/money'

const SHORTCUT_COLUMNS = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' }

/** The overview's empty-state lines (mobile-first spec §13), word for word. */
const OVERVIEW_EMPTY = {
  participants: 'Add participants to get started.',
  collections: 'No collection payments recorded yet.',
  expenses: 'No expenses recorded yet.',
  split: 'Add participants and expenses to calculate the split.',
}

/**
 * The event's header on the dark slate gradient: cover, name, status, type,
 * dates, place and people. The cover photo also fades in behind the right
 * side; without one, soft waves.
 */
function EventHeader({ event, participantCount }) {
  const covers = useCoverUrls(event.cover_image ? [event.cover_image] : [])
  const coverUrl = event.cover_image ? covers.data?.[event.cover_image] : null
  const dates = formatDateRange(event.start_date, event.end_date)
  return (
    <header
      data-surface="dark"
      className="relative isolate overflow-hidden rounded-2xl bg-gradient-primary-strong p-4 text-white shadow-md sm:p-5"
    >
      {coverUrl && (
        <img
          src={coverUrl}
          alt=""
          className="absolute inset-y-0 right-0 -z-20 h-full w-4/5 object-cover opacity-70"
          loading="lazy"
        />
      )}
      <div
        className="absolute inset-0 -z-10 bg-linear-to-r from-storm-gray-deep via-storm-gray/85 to-storm-gray-soft/30"
        aria-hidden="true"
      />
      {!coverUrl && <SurfaceWaves />}
      <div className="flex items-center gap-4">
        <EventCover
          src={coverUrl}
          eventType={event.event_type}
          className="size-16 shrink-0 rounded-xl shadow-md ring-2 ring-white/20 sm:size-20"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="min-w-0 text-lg leading-snug font-extrabold tracking-tight break-words sm:text-2xl">
              {event.name}
            </h1>
            <span className="rounded-full bg-white shadow-xs">
              <StatusBadge kind="event" status={event.status} />
            </span>
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-pale-sky [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-sun-yellow">
            <li className="flex items-center gap-1.5">
              <Tag aria-hidden="true" />
              {eventTypeLabel(event.event_type)}
            </li>
            {dates && (
              <li className="flex items-center gap-1.5">
                <CalendarDays aria-hidden="true" />
                {dates}
              </li>
            )}
            {event.location && (
              <li className="flex min-w-0 items-center gap-1.5">
                <MapPin aria-hidden="true" />
                <span className="min-w-0 break-words">{event.location}</span>
              </li>
            )}
            {typeof participantCount === 'number' && (
              <li className="flex items-center gap-1.5">
                <Users aria-hidden="true" />
                {participantCount} {participantCount === 1 ? 'participant' : 'participants'}
              </li>
            )}
          </ul>
        </div>
      </div>
    </header>
  )
}

/**
 * Event overview (/events/:eventId/overview; mobile-first spec §13): the
 * event's name, dates and participants, five figures (participants,
 * collected, pending, expenses, and the remaining fund as the highlight),
 * the shortcuts Add Participant / Record Collection / Add Expense, the
 * collection progress, what to do next (the spec's empty-state lines) and
 * quick links to the other sections. No charts or reports: those are under
 * Reports in the event menu.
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
      <ActionTile
        key="member"
        to={`${eventPath(event.id, 'participants')}?add=1`}
        icon={UserPlus}
        label="Add Participant"
      />
    ),
    canCollect && (
      <ActionTile key="collect" icon={Wallet} label="Record Collection" onClick={() => setRecording(true)} />
    ),
    canExpense && (
      <ActionTile key="expense" to={eventPath(event.id, 'expenses/create')} icon={Plus} label="Add Expense" primary />
    ),
  ].filter(Boolean)

  const quickLinks = [
    { key: 'participants', icon: Users, label: 'View Members' },
    { key: 'collections', icon: Wallet, label: 'View Collections' },
    { key: 'expenses', icon: ReceiptText, label: 'View Expenses' },
    { key: 'split', icon: Calculator, label: 'Split Expenses' },
  ]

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
    <div className="space-y-6">
      <EventHeader event={event} participantCount={participants ?? undefined} />

      {shortcuts.length > 0 && (
        <div className={cn('-mt-1 grid gap-2.5 sm:gap-3', SHORTCUT_COLUMNS[shortcuts.length])} data-print="hide">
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

      <section aria-labelledby="event-summary-heading" className="space-y-3">
        <SectionHeading id="event-summary-heading" icon={ChartColumnBig} title="Event summary" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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
            icon={ReceiptText}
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
            icon={Layers}
            variant="dark"
            decorIcon={PiggyBank}
            loading={collection.isPending}
            value={fund ? money(fund.balancePaise) : '—'}
            hint={fund ? 'In the event fund' : 'No event fund'}
            className="col-span-2 lg:col-span-4"
          />
        </div>
      </section>

      {hasCollection && c && c.expectedPaise > 0 && <CollectionProgress summary={c} money={money} />}

      {steps.length > 0 && (
        <Card>
          <CardHeader icon={ListChecks} title="Next steps" />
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
        </Card>
      )}

      <section aria-labelledby="quick-actions-heading" className="space-y-3" data-print="hide">
        <SectionHeading id="quick-actions-heading" icon={Zap} title="Quick actions" />
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {quickLinks.map((link) => (
            <ActionTile
              key={link.key}
              to={eventPath(event.id, link.key)}
              icon={link.icon}
              label={link.label}
              layout="stack"
              className="min-h-24"
            />
          ))}
        </div>
      </section>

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
