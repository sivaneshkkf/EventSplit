import {
  ArrowRight,
  CalendarDays,
  Calculator,
  HandCoins,
  Hourglass,
  MapPin,
  Pencil,
  PiggyBank,
  Plus,
  Receipt,
  Scale,
  Tag,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router'
import { StatCard } from '@/components/cards/StatCard'
import { Button, ButtonLink } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { EventCover } from '@/components/common/EventCover'
import { StatusBadge } from '@/components/common/StatusBadge'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { Skeleton, SkeletonBlock } from '@/components/feedback/Skeleton'
import { eventTypeLabel } from '@/config/constants'
import { eventPath } from '@/config/navigation'
import { useEventMembership } from '@/context/eventMembershipContext'
import { RecordCollectionModal } from '@/features/collection/CollectionModals'
import { collectionPermissions, collectionSummary, remainingPaise } from '@/features/collection/collectionRules'
import { ActivityList } from '@/features/event-management/ActivityList'
import { CategoryIcon } from '@/features/expense-management/CategoryIcon'
import { canAddExpenses } from '@/features/expense-management/expenseRules'
import { averagePaise, outstandingPaise } from '@/features/landing/overview'
import { canManageMembers } from '@/features/participant-management/memberRules'
import { buildEventReport } from '@/features/reports/reportRules'
import { useCollection } from '@/hooks/useCollection'
import { useCoverUrls, useEventActivity, useEventSummary } from '@/hooks/useEvents'
import { useExpenses } from '@/hooks/useExpenses'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useEventStatsFor } from '@/hooks/useReports'
import { useBalances } from '@/hooks/useSettlements'
import { formatDate, formatDateRange } from '@/utils/dates'
import { formatAmount, formatMoney, toPaise } from '@/utils/money'

const chart = (name) => lazy(() => import('@/features/event-dashboard/EventCharts').then((m) => ({ default: m[name] })))
const CollectionOverviewChart = chart('CollectionOverviewChart')
const ExpenseBreakdownChart = chart('ExpenseBreakdownChart')
const CollectionStatusChart = chart('CollectionStatusChart')

const RECENT_EXPENSES = 5
const PENDING_PREVIEW = 5

function plural(n, word, many = `${word}s`) {
  return `${n} ${n === 1 ? word : many}`
}

function QueryError({ query, title }) {
  return <ErrorMessage title={title} error={query.error} onRetry={() => query.refetch()} retrying={query.isFetching} />
}

function ViewAll({ to, label = 'View all' }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-9 shrink-0 items-center gap-1 text-sm font-medium text-brand-strong hover:underline"
    >
      {label} <ArrowRight className="size-4" aria-hidden="true" />
    </Link>
  )
}

function NoCollection({ canSetUp, eventId }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-3 text-center">
      <p className="text-sm text-ink-muted">This event has no initial collection.</p>
      {canSetUp && (
        <ButtonLink to={eventPath(eventId, 'settings')} variant="secondary" size="sm">
          Set one up
        </ButtonLink>
      )}
    </div>
  )
}

function EventHeader({ membership, memberCount, actions }) {
  const { event } = membership
  const covers = useCoverUrls(event.cover_image ? [event.cover_image] : [])
  const dates = formatDateRange(event.start_date, event.end_date)
  return (
    <header className="flex flex-col gap-4 rounded-xl border border-line bg-card p-4 shadow-sm lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:items-center">
        <EventCover
          src={event.cover_image ? covers.data?.[event.cover_image] : null}
          eventType={event.event_type}
          className="aspect-[16/7] w-full shrink-0 rounded-lg sm:aspect-square sm:size-24"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="min-w-0 text-xl font-semibold tracking-tight break-words text-ink sm:text-2xl">
              {event.name}
            </h1>
            <StatusBadge kind="event" status={event.status} />
            <StatusBadge kind="role" status={membership.role} />
          </div>
          <p className="mt-1 text-sm text-ink-muted">Your complete financial overview for this event.</p>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted">
            <li className="flex items-center gap-1.5">
              <Tag className="size-4" aria-hidden="true" />
              {eventTypeLabel(event.event_type)}
            </li>
            {event.location && (
              <li className="flex min-w-0 items-center gap-1.5">
                <MapPin className="size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{event.location}</span>
              </li>
            )}
            {dates && (
              <li className="flex items-center gap-1.5">
                <CalendarDays className="size-4" aria-hidden="true" />
                {dates}
              </li>
            )}
            {typeof memberCount === 'number' && (
              <li className="flex items-center gap-1.5">
                <Users className="size-4" aria-hidden="true" />
                {plural(memberCount, 'participant')}
              </li>
            )}
          </ul>
        </div>
      </div>
      {actions.length > 0 && (
        <div className="flex flex-col gap-2 min-[420px]:flex-row min-[420px]:flex-wrap lg:flex-col" data-print="hide">
          {actions}
        </div>
      )}
    </header>
  )
}

function RecentExpenses({ expenses, eventId, currency }) {
  if (expenses.isPending) return <SkeletonBlock lines={4} label="Loading expenses" />
  if (expenses.isError) return <QueryError query={expenses} title="Couldn't load expenses" />
  const latest = expenses.data.slice(0, RECENT_EXPENSES)
  if (!latest.length) return <p className="text-sm text-ink-muted">No expenses yet.</p>
  return (
    <ul className="divide-y divide-line" aria-label="Recent expenses">
      {latest.map((e) => (
        <li key={e.id}>
          <Link to={eventPath(eventId, `expenses/${e.id}`)} className="flex items-center gap-3 py-2.5 hover:bg-canvas">
            <CategoryIcon icon={e.category?.icon} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-ink">{e.title}</span>
              <span className="block truncate text-xs text-ink-muted">
                {e.category?.name ?? 'Uncategorised'} · {formatDate(e.expense_date)}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <span className="text-sm font-medium text-ink tabular-nums">
                {formatMoney(toPaise(e.amount), currency)}
              </span>
              {e.status !== 'approved' && <StatusBadge kind="expense" status={e.status} />}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function PendingCollections({ collection, can, currency, onRecord }) {
  if (collection.isPending) return <SkeletonBlock lines={4} label="Loading collections" />
  if (collection.isError) return <QueryError query={collection} title="Couldn't load the collection" />
  const owing = collection.data.members
    .filter((m) => remainingPaise(m) > 0)
    .sort((a, b) => remainingPaise(b) - remainingPaise(a) || a.name.localeCompare(b.name))
  if (!owing.length) return <p className="text-sm text-ink-muted">Everyone has paid in full.</p>
  return (
    <ul className="divide-y divide-line" aria-label="Pending collections">
      {owing.slice(0, PENDING_PREVIEW).map((m) => {
        const body = (
          <>
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate text-sm text-ink">{m.name}</span>
              <span className="block truncate text-xs text-ink-muted">
                Paid {formatMoney(m.receivedPaise, currency)} of {formatMoney(m.expectedPaise, currency)}
              </span>
            </span>
            <span className="shrink-0 text-sm font-medium text-pending tabular-nums">
              {formatMoney(remainingPaise(m), currency)}
            </span>
          </>
        )
        return (
          <li key={m.memberId}>
            {can.record ? (
              <button
                type="button"
                onClick={() => onRecord(m.memberId)}
                aria-label={`Record a payment from ${m.name}`}
                className="flex w-full items-center gap-3 py-2.5 hover:bg-canvas"
              >
                {body}
              </button>
            ) : (
              <div className="flex items-center gap-3 py-2.5">{body}</div>
            )}
          </li>
        )
      })}
      {owing.length > PENDING_PREVIEW && (
        <li className="pt-2.5 text-xs text-ink-muted">
          and {plural(owing.length - PENDING_PREVIEW, 'more person', 'more people')}
        </li>
      )}
    </ul>
  )
}

function DetailRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-sm text-ink-muted">{label}</dt>
      <dd className="min-w-0 text-right text-sm break-words text-ink">{children}</dd>
    </div>
  )
}

/**
 * Event dashboard (/events/:eventId/dashboard): the event's header and quick
 * actions, money cards from get_my_event_stats, collection figures from the
 * collection, charts, recent activity and expenses, and who still owes the
 * collection. Every amount is in the event's currency.
 */
export default function EventDashboardPage() {
  const membership = useEventMembership()
  const { event } = membership
  usePageTitle(event.name)
  const summary = useEventSummary(event.id)
  const stats = useEventStatsFor(event.id)
  const collection = useCollection(event.id)
  const expenses = useExpenses(event.id)
  const balances = useBalances(event.id)
  const activity = useEventActivity(event.id, { limit: 6 })
  const [recordFor, setRecordFor] = useState(null) // member id, '' for "choose", null closed

  const currency = event.currency
  const money = (p) => formatMoney(p ?? 0, currency)
  const s = stats.data
  const settings = collection.data?.settings ?? null
  const can = collectionPermissions(membership, settings)
  const hasCollection = Boolean(settings?.enabled)
  const c = collection.data ? collectionSummary(collection.data.members) : null
  const memberCount = summary.data?.member_count ?? s?.memberCount
  const report = expenses.data ? buildEventReport({ expenses: expenses.data }) : null
  const isOrganizer = membership.role === 'organizer'

  const actions = []
  if (canAddExpenses(membership))
    actions.push(
      <ButtonLink key="expense" to={eventPath(event.id, 'expenses/create')} icon={Plus}>
        Add Expense
      </ButtonLink>,
    )
  if (can.record)
    actions.push(
      <Button key="collect" variant="secondary" icon={Wallet} onClick={() => setRecordFor('')}>
        Record Collection
      </Button>,
    )
  if (canManageMembers(membership.role))
    actions.push(
      <ButtonLink key="member" to={`${eventPath(event.id, 'participants')}?add=1`} variant="secondary" icon={UserPlus}>
        Add Participant
      </ButtonLink>,
    )

  const collectionHint = !collection.data
    ? undefined
    : hasCollection
      ? `${c.paidCount} fully paid · ${c.percent}% collected`
      : 'No initial collection'

  return (
    <div className="space-y-6">
      <EventHeader membership={membership} memberCount={memberCount} actions={actions} />

      {stats.isError ? (
        <QueryError query={stats} title="Couldn't load the event totals" />
      ) : (
        <>
          <section
            aria-label="Key figures"
            className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 lg:grid-cols-4"
          >
            <StatCard
              label="Total Collected"
              icon={Wallet}
              iconTone="receive"
              loading={stats.isPending}
              value={money(s?.collectedPaise)}
              hint={collectionHint}
            />
            <StatCard
              label="Total Expenses"
              icon={Receipt}
              iconTone="pay"
              loading={stats.isPending}
              value={money(s?.expenseTotalPaise)}
              hint={
                s
                  ? `${plural(s.expenseCount, 'approved expense')}${summary.data?.pending_expense_count ? ` · ${summary.data.pending_expense_count} pending` : ''}`
                  : undefined
              }
            />
            <StatCard
              label="Remaining Event Fund"
              icon={PiggyBank}
              iconTone="accent"
              loading={stats.isPending}
              tone={s?.fundBalancePaise < 0 ? 'pay' : 'default'}
              value={s?.fundBalancePaise === null ? '—' : money(s?.fundBalancePaise)}
              hint={
                s?.fundBalancePaise === null ? 'No event fund' : 'Collections − fund expenses − refunds ± adjustments'
              }
            />
            <StatCard
              label="Total Members"
              icon={Users}
              loading={summary.isPending && stats.isPending}
              value={memberCount ?? 0}
              hint={
                c && hasCollection
                  ? `${c.paidCount} fully paid · ${c.partialCount + c.unpaidCount} pending`
                  : 'Invited and active'
              }
            />
          </section>

          <section
            aria-label="More figures"
            className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 lg:grid-cols-4"
          >
            <StatCard
              label="Pending Collection"
              icon={Hourglass}
              iconTone="pending"
              tone={s?.pendingCollectionPaise ? 'pending' : 'default'}
              loading={stats.isPending}
              value={money(s?.pendingCollectionPaise)}
              hint={hasCollection || !collection.data ? 'Still to be collected' : 'No initial collection'}
            />
            <StatCard
              label="Total Personal Payments"
              icon={HandCoins}
              loading={stats.isPending}
              value={money(s?.personalPaidPaise)}
              hint="Expenses members paid themselves"
            />
            <StatCard
              label="Outstanding Settlement"
              icon={Scale}
              iconTone="pending"
              loading={balances.isPending}
              value={balances.isError ? '—' : money(outstandingPaise(balances.data))}
              hint={
                balances.isError
                  ? "Couldn't load balances"
                  : summary.data?.pending_settlement_count
                    ? `${plural(summary.data.pending_settlement_count, 'payment')} waiting for confirmation`
                    : 'Still owed to members'
              }
            />
            <StatCard
              label="Average Per Participant"
              icon={Calculator}
              loading={stats.isPending}
              value={money(averagePaise(s?.expenseTotalPaise ?? 0, s?.memberCount ?? 0))}
              hint="Approved expenses ÷ participants"
            />
          </section>
        </>
      )}

      <section aria-label="Charts" className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Collection Overview" description="Expected, received and pending" />
          {collection.isPending ? (
            <Skeleton className="h-52 w-full" />
          ) : collection.isError ? (
            <QueryError query={collection} title="Couldn't load the collection" />
          ) : hasCollection ? (
            <Suspense fallback={<Skeleton className="h-52 w-full" />}>
              <CollectionOverviewChart summary={c} currency={currency} />
            </Suspense>
          ) : (
            <NoCollection canSetUp={can.configure} eventId={event.id} />
          )}
        </Card>
        <Card>
          <CardHeader title="Expense Breakdown" description="Approved expenses by category" />
          {expenses.isPending ? (
            <Skeleton className="h-40 w-full" />
          ) : expenses.isError ? (
            <QueryError query={expenses} title="Couldn't load expenses" />
          ) : report.categories.length ? (
            <Suspense fallback={<Skeleton className="h-40 w-full" />}>
              <ExpenseBreakdownChart
                categories={report.categories}
                totalPaise={report.summary.totalPaise}
                currency={currency}
              />
            </Suspense>
          ) : (
            <p className="flex min-h-40 items-center justify-center text-sm text-ink-muted">
              No approved expenses yet.
            </p>
          )}
        </Card>
        <Card>
          <CardHeader title="Collection Status" description="Participants by how much they've paid" />
          {collection.isPending ? (
            <Skeleton className="h-40 w-full" />
          ) : collection.isError ? (
            <QueryError query={collection} title="Couldn't load the collection" />
          ) : hasCollection && c.people > 0 ? (
            <Suspense fallback={<Skeleton className="h-40 w-full" />}>
              <CollectionStatusChart summary={c} />
            </Suspense>
          ) : (
            <NoCollection canSetUp={can.configure} eventId={event.id} />
          )}
        </Card>
      </section>

      <section aria-label="Recent" className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Recent Activity" action={<ViewAll to={eventPath(event.id, 'activity')} />} />
          <ActivityList query={activity} />
        </Card>
        <Card>
          <CardHeader title="Recent Expenses" action={<ViewAll to={eventPath(event.id, 'expenses')} />} />
          <RecentExpenses expenses={expenses} eventId={event.id} currency={currency} />
        </Card>
        <Card>
          <CardHeader title="Pending Collections" action={<ViewAll to={eventPath(event.id, 'collections')} />} />
          {collection.data && !hasCollection ? (
            <NoCollection canSetUp={can.configure} eventId={event.id} />
          ) : (
            <PendingCollections
              collection={collection}
              can={can}
              currency={currency}
              onRecord={(memberId) => setRecordFor(memberId)}
            />
          )}
        </Card>
      </section>

      <Card>
        <CardHeader
          title="About this event"
          action={
            isOrganizer && (
              <ButtonLink to={eventPath(event.id, 'settings')} variant="secondary" size="sm" icon={Pencil}>
                Edit event
              </ButtonLink>
            )
          }
        />
        {event.description ? (
          <p className="mb-3 text-sm whitespace-pre-line break-words text-ink">{event.description}</p>
        ) : (
          <p className="mb-3 text-sm text-ink-muted">No description.</p>
        )}
        <dl className="divide-y divide-line border-t border-line">
          <DetailRow label="Currency">{event.currency}</DetailRow>
          <DetailRow label="Estimated budget">
            {event.budget === null || event.budget === undefined
              ? 'Not set'
              : formatAmount(event.budget, event.currency)}
          </DetailRow>
          <DetailRow label="Expense approval">
            {event.require_expense_approval
              ? "On: participants' expenses need approval"
              : 'Off: expenses count straight away'}
          </DetailRow>
        </dl>
      </Card>

      {recordFor !== null && collection.data && (
        <RecordCollectionModal
          eventId={event.id}
          members={collection.data.members}
          currency={currency}
          initialMemberId={recordFor}
          onClose={() => setRecordFor(null)}
        />
      )}
    </div>
  )
}
