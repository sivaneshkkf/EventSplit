import { CalendarDays, ChevronRight, MapPin, Users } from 'lucide-react'
import { Link } from 'react-router'
import { EventCover } from '@/components/common/EventCover'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Skeleton } from '@/components/feedback/Skeleton'
import { eventTypeLabel } from '@/config/constants'
import { eventPath } from '@/config/navigation'
import { cn } from '@/utils/cn'
import { formatDateRange } from '@/utils/dates'
import { formatMoney } from '@/utils/money'

function memberLabel(count) {
  return `${count} ${count === 1 ? 'participant' : 'participants'}`
}

/** Collected / Expenses for one event, in its own currency. */
function MoneyFigures({ stats, loading, currency, className }) {
  const figures = [
    { label: 'Collected', paise: stats?.collectedPaise },
    { label: 'Expenses', paise: stats?.expenseTotalPaise },
  ]
  return (
    <dl className={cn('grid grid-cols-2 gap-3', className)}>
      {figures.map(({ label, paise }) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-ink-muted">{label}</dt>
          <dd className="truncate text-sm font-semibold text-ink tabular-nums">
            {loading ? <Skeleton className="mt-1 h-4 w-16" /> : stats ? formatMoney(paise, currency) : '—'}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * An event on the landing page. `layout="grid"` is a card with the cover on
 * top; `layout="list"` is a compact row. The whole card is one link to the
 * event's dashboard. `stats` is the event's row from get_my_event_stats.
 */
export function EventCard({ event, coverUrl, stats, statsLoading = false, layout = 'grid', className }) {
  const to = eventPath(event.id)
  const dates = formatDateRange(event.start_date, event.end_date)
  const members = stats?.memberCount ?? event.member_count
  const currency = stats?.currency ?? event.currency

  if (layout === 'list') {
    return (
      <Link
        to={to}
        className={cn(
          'flex min-w-0 items-center gap-3 rounded-xl border border-line bg-card p-3 shadow-sm transition-all hover:border-brand/40 hover:shadow-md',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
          className,
        )}
      >
        <EventCover
          src={coverUrl}
          eventType={event.event_type}
          className="size-14 shrink-0 rounded-lg"
          iconClassName="size-6"
        />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="min-w-0 truncate font-semibold text-ink">{event.name}</h3>
            <StatusBadge kind="event" status={event.status} />
          </div>
          <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-ink-muted">
            <span>{eventTypeLabel(event.event_type)}</span>
            {dates && <span>{dates}</span>}
            {event.location && <span className="min-w-0 truncate">{event.location}</span>}
            {typeof members === 'number' && <span>{memberLabel(members)}</span>}
          </p>
        </div>
        <MoneyFigures
          stats={stats}
          loading={statsLoading}
          currency={currency}
          className="hidden w-56 shrink-0 sm:grid"
        />
        <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
      </Link>
    )
  }

  return (
    <Link
      to={to}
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
        <MoneyFigures
          stats={stats}
          loading={statsLoading}
          currency={currency}
          className="mt-auto border-t border-line pt-3"
        />
      </div>
    </Link>
  )
}
