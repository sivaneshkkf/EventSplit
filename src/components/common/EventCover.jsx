import {
  Bike,
  Briefcase,
  Cake,
  CalendarDays,
  Car,
  Heart,
  Map,
  Plane,
  Tent,
  TreePine,
  Trophy,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/utils/cn'

const EVENT_TYPE_ICONS = {
  travel: Plane,
  tour: Map,
  bike_trip: Bike,
  road_trip: Car,
  family_function: Users,
  birthday_party: Cake,
  wedding: Heart,
  office_outing: Briefcase,
  sports: Trophy,
  camping: Tent,
  picnic: TreePine,
  other: CalendarDays,
}

/** The icon of an event's category (type). Decorative. */
export function EventTypeIcon({ eventType, className }) {
  const Icon = EVENT_TYPE_ICONS[eventType] ?? CalendarDays
  return <Icon className={className} aria-hidden="true" />
}

/**
 * The event's cover image, or a calm placeholder with the event type's icon
 * when there is none (or it fails to load). Decorative: the event name is
 * always shown next to it.
 */
export function EventCover({ src, eventType, className, iconClassName }) {
  const [failed, setFailed] = useState(false)
  const Icon = EVENT_TYPE_ICONS[eventType] ?? CalendarDays

  return (
    <div className={cn('relative overflow-hidden bg-gradient-soft', className)}>
      {src && !failed ? (
        <img src={src} alt="" className="size-full object-cover" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <div className="flex size-full items-center justify-center text-slate-blue/70">
          <Icon className={cn('size-8', iconClassName)} aria-hidden="true" />
        </div>
      )}
    </div>
  )
}
