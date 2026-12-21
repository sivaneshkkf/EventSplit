import { Activity, CalendarClock, CalendarDays, CalendarPlus, CircleCheck, FilterX, Plus } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { EventCard } from '@/components/cards/EventCard'
import { StatCard } from '@/components/cards/StatCard'
import { Button, ButtonLink } from '@/components/common/Button'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { Skeleton } from '@/components/feedback/Skeleton'
import { SearchField } from '@/components/forms/SearchField'
import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { SectionHeading } from '@/components/common/SectionHeading'
import { DEFAULT_FILTERS, filterEvents, hasActiveFilters, STATUS_TABS } from '@/features/event-management/eventFilters'
import { eventCounts } from '@/features/reports/reportRules'
import { useCoverUrls, useMyEvents } from '@/hooks/useEvents'
import { usePageTitle } from '@/hooks/usePageTitle'

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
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

function EventsSkeleton() {
  return (
    <div role="status" aria-live="polite" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <span className="sr-only">Loading events</span>
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-72 rounded-2xl" />
      ))}
    </div>
  )
}

/**
 * My Events (mobile-first spec §3): search by name or location and the
 * All / Upcoming / Active / Completed tabs (both kept in the URL), then a
 * card per event, newest first.
 */
function MyEvents({ events }) {
  const [params, setParams] = useSearchParams()
  const filters = {
    ...DEFAULT_FILTERS,
    q: params.get('q') ?? DEFAULT_FILTERS.q,
    status: params.get('status') ?? DEFAULT_FILTERS.status,
  }
  const visible = filterEvents(events.data, filters)
  const covers = useCoverUrls(visible.map((event) => event.cover_image))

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
    setParams({}, { replace: true })
  }

  const total = events.data?.length ?? 0
  const filtered = hasActiveFilters(filters)

  return (
    <section aria-labelledby="my-events-heading" className="space-y-4">
      <SectionHeading
        id="my-events-heading"
        icon={CalendarDays}
        title="My Events"
        description="Your trips, tours, functions, and other events."
      />

      {(events.isPending || total > 0) && (
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchField
              value={filters.q}
              onChange={(value) => setFilter('q', value)}
              label="Search events"
              placeholder="Search by name or location…"
              className="min-w-0 flex-1"
            />
            <SegmentedControl
              label="Status"
              value={STATUS_TABS.some((t) => t.value === filters.status) ? filters.status : null}
              onChange={(value) => setFilter('status', value)}
              options={STATUS_TABS}
              className="sm:w-auto sm:flex-none"
            />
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
        <EventsSkeleton />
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
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Events">
          {visible.map((event) => (
            <li key={event.id} className="min-w-0">
              <EventCard
                event={event}
                coverUrl={event.cover_image ? covers.data?.[event.cover_image] : null}
                className="h-full"
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * The landing page (`/`, mobile-first spec §3): a welcome header with
 * + Create Event, four count cards (total, active, upcoming, completed) and
 * My Events. No money or charts here: those are per event. Opening an event
 * goes to its workspace (/events/:eventId/overview).
 */
export default function HomePage() {
  usePageTitle('All Events')
  const events = useMyEvents()

  return (
    <div className="space-y-8">
      {/* Welcome: the one dark-gradient surface on this page. */}
      <header
        data-surface="dark"
        className="relative isolate overflow-hidden rounded-2xl bg-gradient-dark px-5 py-6 text-white shadow-md sm:px-8 sm:py-8"
      >
        <div
          className="pointer-events-none absolute -top-16 -right-12 -z-10 size-56 rounded-full bg-storm-gray-soft/70 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-20 left-1/4 -z-10 size-48 rounded-full bg-sun-yellow/15 blur-3xl"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-widest text-sun-yellow uppercase">EventSplit</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">Welcome to EventSplit</h1>
            <p className="mt-1.5 max-w-xl text-sm text-pale-sky sm:text-base">
              Manage your events, shared expenses, and group finances in one place.
            </p>
          </div>
          <ButtonLink to="/events/create" icon={Plus} className="shrink-0 self-start sm:self-auto">
            Create Event
          </ButtonLink>
        </div>
      </header>

      <OverallStats events={events} />
      <MyEvents events={events} />
    </div>
  )
}
