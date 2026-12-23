import { ArrowRight, CalendarDays, MapPin, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { ScenicArt } from '@/components/common/ScenicArt'
import { eventPath } from '@/config/navigation'
import { cn } from '@/utils/cn'
import { formatDateRangeShort } from '@/utils/dates'

/** Status dot colours, chosen to read on the dark glass pill. The word always carries the meaning. */
const STATUS_DOTS = {
  active: 'bg-[#4ade80]',
  upcoming: 'bg-sun-yellow',
  completed: 'bg-pale-sky',
  cancelled: 'bg-[#f87171]',
}

function statusLabel(status) {
  const text = String(status ?? '').replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * An event as a photo card (All Events): the cover photo fills the card, or
 * a scenic drawing seeded by the event when there is none. The status sits on
 * top; the name, place, dates and participant count sit on a dark gradient at
 * the bottom. The whole card is one link to the event's overview. `index`
 * staggers the entrance; `isNew` marks the event just created.
 */
export function EventPhotoCard({ event, coverUrl, index = 0, isNew = false, className }) {
  const [failed, setFailed] = useState(false)
  const dates = formatDateRangeShort(event.start_date, event.end_date)
  const members = event.member_count
  const photo = coverUrl && !failed

  return (
    <Link
      to={eventPath(event.id)}
      style={{ animationDelay: `${Math.min(index, 11) * 60}ms` }}
      className={cn(
        'group relative isolate flex aspect-[4/3] min-h-64 w-full min-w-0 animate-card-in flex-col justify-between overflow-hidden rounded-3xl bg-storm-gray p-4 text-white shadow-md sm:p-5',
        isNew && 'ring-4 ring-sun-yellow',
        'transition-[transform,box-shadow] duration-300 ease-out-soft hover:-translate-y-1 hover:shadow-xl active:translate-y-0 active:scale-[0.985]',
        'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-storm-gray',
        className,
      )}
    >
      <div className="absolute inset-0 -z-20 overflow-hidden" aria-hidden="true">
        {photo ? (
          <img
            src={coverUrl}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setFailed(true)}
            className="size-full object-cover transition-transform duration-[1400ms] ease-out-soft group-hover:scale-110"
          />
        ) : (
          <ScenicArt
            seed={event.id}
            className="size-full transition-transform duration-[1400ms] ease-out-soft group-hover:scale-110"
          />
        )}
      </div>
      {/* Dark at the bottom where the text sits, and a touch at the top behind the status. */}
      <div
        className="absolute inset-0 -z-10 bg-linear-to-t from-storm-gray-deep/95 via-storm-gray-deep/60 via-45% to-storm-gray-deep/0 to-80%"
        aria-hidden="true"
      />
      <div
        className="absolute inset-x-0 top-0 -z-10 h-20 bg-linear-to-b from-storm-gray-deep/35 to-transparent"
        aria-hidden="true"
      />
      {/* A soft light that sweeps across on hover. */}
      <span
        className="pointer-events-none absolute inset-y-0 -left-2/3 -z-10 w-1/2 -skew-x-12 bg-linear-to-r from-transparent via-white/15 to-transparent opacity-0 transition-[translate,opacity] duration-1000 ease-out-soft group-hover:translate-x-[320%] group-hover:opacity-100"
        aria-hidden="true"
      />

      <div className="flex items-center gap-2 text-xs font-semibold">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-storm-gray-deep/55 px-2.5 py-1 text-white shadow-sm ring-1 ring-white/20 backdrop-blur-md">
          <span
            className={cn('size-1.5 rounded-full', STATUS_DOTS[event.status] ?? 'bg-[#a5b3c0]')}
            aria-hidden="true"
          />
          {statusLabel(event.status)}
        </span>
        {isNew && <span className="rounded-full bg-sun-yellow px-2.5 py-1 text-storm-gray shadow-sm">New</span>}
      </div>

      <div className="[text-shadow:0_1px_12px_rgb(0_0_0/0.35)]">
        <h3 className="line-clamp-2 text-xl leading-tight font-extrabold tracking-tight break-words sm:text-2xl">
          {event.name}
        </h3>
        <div className="mt-2 flex items-end justify-between gap-3">
          <ul className="min-w-0 space-y-1 text-sm text-pale-sky [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-sun-yellow">
            {event.location && (
              <li className="flex min-w-0 items-center gap-1.5">
                <MapPin aria-hidden="true" />
                <span className="min-w-0 truncate">{event.location}</span>
              </li>
            )}
            {dates && (
              <li className="flex items-center gap-1.5">
                <CalendarDays aria-hidden="true" />
                {dates}
              </li>
            )}
            {typeof members === 'number' && (
              <li className="flex items-center gap-1.5">
                <Users aria-hidden="true" />
                {members} {members === 1 ? 'participant' : 'participants'}
              </li>
            )}
          </ul>
          <span
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-md transition-[background-color,color,transform] duration-300 ease-out-soft group-hover:translate-x-0.5 group-hover:bg-sun-yellow group-hover:text-storm-gray group-hover:ring-sun-yellow"
            aria-hidden="true"
          >
            <ArrowRight className="size-5" />
          </span>
        </div>
      </div>
    </Link>
  )
}
