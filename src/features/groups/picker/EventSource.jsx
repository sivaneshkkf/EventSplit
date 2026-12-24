import { CalendarDays, ChevronRight, Info, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/common/Button'
import { EventCover } from '@/components/common/EventCover'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { SearchField } from '@/components/forms/SearchField'
import { filterEvents } from '@/features/event-management/eventFilters'
import { useAuth } from '@/hooks/useAuth'
import { useCoverUrls, useMyEvents } from '@/hooks/useEvents'
import { useRoster } from '@/hooks/useMembers'
import { formatDateRangeShort } from '@/utils/dates'
import { countLabel, peopleFromRoster } from '../peopleRules'
import { PeopleSource } from './PeopleSource'

function EventList({ exceptEventId, onPick }) {
  const [q, setQ] = useState('')
  const events = useMyEvents()
  const covers = useCoverUrls(events.data?.map((event) => event.cover_image))
  if (events.isPending) return <SkeletonBlock lines={5} label="Loading your events" />
  if (events.isError) {
    return (
      <ErrorMessage
        title="Couldn't load your events"
        error={events.error}
        onRetry={() => events.refetch()}
        retrying={events.isFetching}
      />
    )
  }
  const others = events.data.filter((event) => event.id !== exceptEventId)
  if (others.length === 0) {
    return (
      <EmptyState
        icon={CalendarDays}
        title="No other events yet"
        description="Once you have another event, you can copy its people from here."
        className="border-none"
      />
    )
  }
  const shown = filterEvents(others, { q })
  return (
    <div className="min-h-[45dvh] space-y-3">
      <SearchField value={q} onChange={setQ} label="Search events" placeholder="Search your events…" />
      {shown.length === 0 && <p className="py-8 text-center text-sm text-ink-muted">No events match “{q.trim()}”.</p>}
      <ul className="space-y-2" aria-label="Events">
        {shown.map((event) => (
          <li key={event.id}>
            <button
              type="button"
              onClick={() => onPick(event)}
              className="group flex w-full items-center gap-3 rounded-2xl border border-line bg-card p-2.5 text-left transition-[border-color,box-shadow] duration-200 hover:border-line-strong hover:shadow-sm"
            >
              <EventCover
                src={event.cover_image ? covers.data?.[event.cover_image] : null}
                eventType={event.event_type}
                className="size-14 shrink-0 rounded-xl"
                iconClassName="size-6"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-ink">{event.name}</span>
                <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-ink-muted">
                  <span>{formatDateRangeShort(event.start_date, event.end_date)}</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users className="size-3.5" aria-hidden="true" />
                    {countLabel(event.member_count, 'participant')}
                  </span>
                </span>
              </span>
              <ChevronRight
                className="size-5 shrink-0 text-ink-muted transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function EventPeople({ event, picker, onBack }) {
  const { user } = useAuth()
  const roster = useRoster(event.id)
  const people = useMemo(
    () => peopleFromRoster(roster.data, { eventName: event.name, exceptUserId: user?.id }),
    [roster.data, event.name, user?.id],
  )
  const manager = event.my_role === 'organizer' || event.my_role === 'admin'

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas py-2 pr-2 pl-3">
        <p className="min-w-0 text-sm text-ink-muted">
          From <strong className="font-semibold break-words text-ink">{event.name}</strong>
        </p>
        <Button variant="secondary" size="sm" onClick={onBack}>
          Change event
        </Button>
      </div>
      <p className="flex gap-2 text-xs text-ink-muted">
        <Info className="mt-px size-4 shrink-0" aria-hidden="true" />
        {manager
          ? 'Only names, mobile numbers and emails are copied. No payments, expenses, settlements or roles.'
          : 'Only names are copied: mobile numbers and emails are visible to the organizer and admins of that event.'}
      </p>
      {roster.isPending ? (
        <SkeletonBlock lines={5} label="Loading participants" />
      ) : roster.isError ? (
        <ErrorMessage
          title="Couldn't load the participants"
          error={roster.error}
          onRetry={() => roster.refetch()}
          retrying={roster.isFetching}
        />
      ) : people.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Only you in this event"
          description="Choose another event."
          className="border-none"
        />
      ) : (
        <PeopleSource people={people} picker={picker} label="Participants" placeholder="Search participants…" />
      )}
    </div>
  )
}

/** "Copy from an existing event": choose the event, then who to copy. */
export function EventSource({ event, onEvent, exceptEventId, picker }) {
  return event ? (
    <EventPeople key={event.id} event={event} picker={picker} onBack={() => onEvent(null)} />
  ) : (
    <EventList exceptEventId={exceptEventId} onPick={onEvent} />
  )
}
