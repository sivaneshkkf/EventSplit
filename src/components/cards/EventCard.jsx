import { ArrowRight, CalendarDays, MapPin, Users } from 'lucide-react'
import { Link } from 'react-router'
import { EventCover } from '@/components/common/EventCover'
import { StatusBadge } from '@/components/common/StatusBadge'
import { eventTypeLabel } from '@/config/constants'
import { eventPath } from '@/config/navigation'
import { cn } from '@/utils/cn'
import { formatDateRange } from '@/utils/dates'

function memberLabel(count) {
  return `${count} ${count === 1 ? 'participant' : 'participants'}`
}

/**
 * An event on the landing page (mobile-first spec §3): cover, status, name,
 * type, location, dates and participant count. No money: that is per event
 * and lives inside it. The whole card is one link to the event's overview.
 */
export function EventCard({ event, coverUrl, className }) {
  const dates = formatDateRange(event.start_date, event.end_date)
  const members = event.member_count

  return (
    <Link
      to={eventPath(event.id)}
      className={cn(
        'group flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-card shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-md',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        className,
      )}
    >
      <div className="relative">
        <EventCover src={coverUrl} eventType={event.event_type} className="aspect-[16/7] w-full" />
        <span className="absolute top-3 left-3 rounded-full bg-card shadow-sm">
          <StatusBadge kind="event" status={event.status} />
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <h3 className="line-clamp-2 font-semibold break-words text-ink group-hover:text-brand-strong">
            {event.name}
          </h3>
          <p className="text-sm text-ink-muted">
            {eventTypeLabel(event.event_type)}
            {event.my_role && event.my_role !== 'participant' && (
              <span> · You're {event.my_role === 'admin' ? 'an admin' : 'the organizer'}</span>
            )}
          </p>
        </div>
        <ul className="space-y-1 text-sm text-ink-muted">
          {event.location && (
            <li className="flex items-center gap-2">
              <MapPin className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 truncate">{event.location}</span>
            </li>
          )}
          {dates && (
            <li className="flex items-center gap-2">
              <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 truncate">{dates}</span>
            </li>
          )}
          {typeof members === 'number' && (
            <li className="flex items-center gap-2">
              <Users className="size-4 shrink-0" aria-hidden="true" />
              <span>{memberLabel(members)}</span>
            </li>
          )}
        </ul>
        <span className="mt-auto flex min-h-11 items-center justify-between border-t border-line pt-3 text-sm font-medium text-brand-strong">
          Open event
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </div>
    </Link>
  )
}
