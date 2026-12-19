import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CircleCheck,
  FilterX,
  HandCoins,
  LayoutGrid,
  List,
  Plus,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { EventCard } from '@/components/cards/EventCard'
import { StatCard } from '@/components/cards/StatCard'
import { Button, ButtonLink } from '@/components/common/Button'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { Skeleton } from '@/components/feedback/Skeleton'
import { SearchField } from '@/components/forms/SearchField'
import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { SelectField } from '@/components/forms/SelectField'
import { EVENT_TYPES } from '@/config/constants'
import { eventPath } from '@/config/navigation'
import {
  DATE_FILTERS,
  DEFAULT_FILTERS,
  filterEvents,
  hasActiveFilters,
  SORT_OPTIONS,
  STATUS_TABS,
} from '@/features/event-management/eventFilters'
import { eventCounts } from '@/features/reports/reportRules'
import { useCoverUrls, useMyEvents } from '@/hooks/useEvents'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useDashboard, useEventStats } from '@/hooks/useReports'
import { cn } from '@/utils/cn'
import { formatMoney } from '@/utils/money'

const VIEW_STORAGE_KEY = 'eventsplit.events.view'

function readView() {
  try {
    return window.localStorage.getItem(VIEW_STORAGE_KEY) === 'list' ? 'list' : 'grid'
  } catch {
    return 'grid'
  }
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function ViewToggle({ view, onChange }) {
  const options = [
    { value: 'grid', label: 'Grid view', icon: LayoutGrid },
    { value: 'list', label: 'List view', icon: List },
  ]
  return (
    <div role="group" aria-label="Layout" className="flex shrink-0 rounded-lg border border-line bg-card p-0.5">
      {options.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-label={label}
          aria-pressed={view === value}
          onClick={() => onChange(value)}
          className={cn(
            'flex size-10 items-center justify-center rounded-md transition-colors',
            view === value ? 'bg-brand/10 text-brand-strong' : 'text-ink-muted hover:text-ink',
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
        </button>
      ))}
    </div>
  )
}

/**
 * Event counts across all your events. Money is per event, so it stays on
 * each event card and inside the event (no totals across events here).
 */
function OverallStats({ events }) {
  const counts = eventCounts(events.data)
  const countsLoading = events.isPending

  return (
    <section aria-label="Overall statistics">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Total Events"
          icon={CalendarDays}
          loading={countsLoading}
          value={counts.total}
          hint="You organize or take part in"
        />
        <StatCard
          label="Active Events"
          icon={Activity}
          iconTone="receive"
          loading={countsLoading}
          value={counts.active}
          hint="Happening now"
        />
        <StatCard
          label="Upcoming"
          icon={CalendarClock}
          iconTone="accent"
          loading={countsLoading}
          value={counts.upcoming}
          hint="Not started yet"
        />
        <StatCard
          label="Completed"
          icon={CircleCheck}
          iconTone="pending"
          loading={countsLoading}
          value={counts.completed}
          hint="Finished events"
        />
      </div>
    </section>
  )
}

/** What needs the user across events: money they owe or are owed, and payments to confirm. Hidden when nothing. */
function NeedsAttention() {
  const dashboard = useDashboard()
  if (dashboard.isError) {
    return (
      <ErrorMessage
        title="Couldn't load what you owe and are owed"
        error={dashboard.error}
        onRetry={() => dashboard.refetch()}
        retrying={dashboard.isFetching}
      />
    )
  }
  if (!dashboard.data) return null
  const owe = dashboard.data.totals.filter((t) => t.toPayPaise > 0)
  const owed = dashboard.data.totals.filter((t) => t.toReceivePaise > 0)
  const waiting = dashboard.data.pendingSettlements
  if (!owe.length && !owed.length && !waiting.length) return null

  return (
    <section aria-labelledby="attention-heading" className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <h2 id="attention-heading" className="text-base font-semibold text-ink">
        Needs your attention
      </h2>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {owe.length > 0 && (
          <p className="flex items-center gap-3 text-sm text-ink">
            <ArrowUpRight className="size-5 shrink-0 text-pay" aria-hidden="true" />
            <span>
              You need to pay{' '}
              <strong className="text-pay tabular-nums">
                {owe.map((t) => formatMoney(t.toPayPaise, t.currency)).join(' + ')}
              </strong>
            </span>
          </p>
        )}
        {owed.length > 0 && (
          <p className="flex items-center gap-3 text-sm text-ink">
            <ArrowDownLeft className="size-5 shrink-0 text-receive" aria-hidden="true" />
            <span>
              You will receive{' '}
              <strong className="text-receive tabular-nums">
                {owed.map((t) => formatMoney(t.toReceivePaise, t.currency)).join(' + ')}
              </strong>
            </span>
          </p>
        )}
      </div>
      {waiting.length > 0 && (
        <ul className="mt-3 divide-y divide-line border-t border-line" aria-label="Payments waiting">
          {waiting.map((p) => (
            <li key={p.id}>
              <Link
                to={eventPath(p.event_id, 'settlements')}
                className="flex items-center gap-3 py-2.5 hover:bg-canvas"
              >
                <HandCoins className="size-5 shrink-0 text-pending" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink">
                    {p.direction === 'pay'
                      ? `You paid ${p.to_name}: waiting for them to confirm`
                      : `${p.from_name} paid you: confirm it`}
                  </span>
                  <span className="block truncate text-xs text-ink-muted">{p.event_name}</span>
                </span>
                <span className="shrink-0 text-sm font-medium text-ink tabular-nums">
                  {formatMoney(p.amountPaise, p.currency)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function EventsSkeleton({ view }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={view === 'grid' ? 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-3'}
    >
      <span className="sr-only">Loading events</span>
      {Array.from({ length: view === 'grid' ? 3 : 4 }, (_, i) => (
        <Skeleton key={i} className={view === 'grid' ? 'h-80 rounded-xl' : 'h-20 rounded-xl'} />
      ))}
    </div>
  )
}

/** My Events: search, status tabs, type/date filters, sorting, grid or list. Filters live in the URL. */
function MyEvents({ events, stats }) {
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState(readView)

  const filters = {
    q: params.get('q') ?? DEFAULT_FILTERS.q,
    type: params.get('type') ?? DEFAULT_FILTERS.type,
    status: params.get('status') ?? DEFAULT_FILTERS.status,
    date: params.get('date') ?? DEFAULT_FILTERS.date,
    sort: params.get('sort') ?? DEFAULT_FILTERS.sort,
  }
  const visible = filterEvents(events.data, filters)
  const covers = useCoverUrls(visible.map((event) => event.cover_image))
  const statsById = new Map((stats.data?.events ?? []).map((row) => [row.eventId, row]))

  function setFilter(key, value) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (!value || value === DEFAULT_FILTERS[key]) next.delete(key)
        else next.set(key, value)
        return next
      },
      { replace: true },
    )
  }

  function clearFilters() {
    setParams(filters.sort !== DEFAULT_FILTERS.sort ? { sort: filters.sort } : {}, { replace: true })
  }

  function changeView(next) {
    setView(next)
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next)
    } catch {
      // Private mode: the choice just isn't remembered.
    }
  }

  const total = events.data?.length ?? 0
  const filtered = hasActiveFilters(filters)

  return (
    <section aria-labelledby="my-events-heading" className="space-y-4">
      <div>
        <h2 id="my-events-heading" className="text-lg font-semibold tracking-tight text-ink">
          My Events
        </h2>
        <p className="text-sm text-ink-muted">Your trips, tours, functions, and other events.</p>
      </div>

      {(events.isPending || total > 0) && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <SearchField
              value={filters.q}
              onChange={(value) => setFilter('q', value)}
              label="Search events"
              placeholder="Search by name, location or category…"
              className="min-w-0 flex-1"
            />
            <ViewToggle view={view} onChange={changeView} />
          </div>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <SegmentedControl
              label="Status"
              value={STATUS_TABS.some((t) => t.value === filters.status) ? filters.status : null}
              onChange={(value) => setFilter('status', value)}
              options={STATUS_TABS}
              className="lg:w-auto lg:flex-none"
            />
            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3 lg:flex-1">
              <SelectField
                label="Category"
                className="[&_label]:sr-only"
                placeholder="All categories"
                options={EVENT_TYPES}
                value={filters.type}
                onChange={(e) => setFilter('type', e.target.value)}
              />
              <SelectField
                label="Dates"
                className="[&_label]:sr-only"
                options={DATE_FILTERS}
                value={filters.date}
                onChange={(e) => setFilter('date', e.target.value)}
              />
              <SelectField
                label="Sort by"
                className="[&_label]:sr-only"
                options={SORT_OPTIONS}
                value={filters.sort}
                onChange={(e) => setFilter('sort', e.target.value)}
              />
            </div>
          </div>
          {!events.isPending && total > 0 && (
            <div className="flex min-h-9 items-center justify-between gap-3 text-sm text-ink-muted">
              <p aria-live="polite">{filtered ? `${visible.length} of ${total} events` : plural(total, 'event')}</p>
              {filtered && (
                <Button variant="ghost" size="sm" icon={FilterX} onClick={clearFilters}>
                  Clear filters
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {events.isPending ? (
        <EventsSkeleton view={view} />
      ) : events.isError ? (
        <ErrorMessage
          title="Couldn't load your events"
          error={events.error}
          onRetry={() => events.refetch()}
          retrying={events.isFetching}
        />
      ) : total === 0 ? (
        <EmptyState
          icon={CalendarPlus}
          title="No events yet"
          description="Create your first trip or event. You'll be its organizer and can invite everyone else."
          action={
            <ButtonLink to="/events/create" icon={Plus}>
              Create New Event
            </ButtonLink>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={FilterX}
          title="No events match"
          description="Try a different search or clear the filters."
          action={
            <Button variant="secondary" icon={FilterX} onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          {stats.isError && (
            <ErrorMessage
              title="Couldn't load each event's money"
              error={stats.error}
              onRetry={() => stats.refetch()}
              retrying={stats.isFetching}
            />
          )}
          <ul
            className={view === 'grid' ? 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-3'}
            aria-label="Events"
          >
            {visible.map((event) => (
              <li key={event.id} className="min-w-0">
                <EventCard
                  event={event}
                  layout={view}
                  coverUrl={event.cover_image ? covers.data?.[event.cover_image] : null}
                  stats={statsById.get(event.id)}
                  statsLoading={stats.isPending}
                  className="h-full"
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

/**
 * The landing page (`/`): a welcome header, overall statistics across every
 * event the user belongs to, then My Events. Opening an event goes to its
 * workspace (/events/:eventId/dashboard).
 */
export default function HomePage() {
  usePageTitle('All Events')
  const events = useMyEvents()
  const stats = useEventStats()

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Welcome to EventSplit</h1>
          <p className="mt-1 text-sm text-ink-muted sm:text-base">
            Manage your events, shared expenses, and group finances in one place.
          </p>
        </div>
        <ButtonLink to="/events/create" icon={Plus} className="shrink-0">
          Create New Event
        </ButtonLink>
      </header>

      <OverallStats events={events} />
      <NeedsAttention />
      <MyEvents events={events} stats={stats} />
    </div>
  )
}
