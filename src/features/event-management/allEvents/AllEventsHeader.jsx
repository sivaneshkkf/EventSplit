import { CalendarDays, Plus } from 'lucide-react'
import { useRef } from 'react'
import { ButtonLink } from '@/components/common/Button'
import { ScenicArt } from '@/components/common/ScenicArt'
import { AccountMenu, NotificationsLink } from '@/components/layout/HeaderActions'
import { cn } from '@/utils/cn'

function canParallax() {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * The All Events header: an animated mountain scene (slow zoom, drifting
 * clouds, a breathing sun, ridges that follow the pointer) under a storm gray
 * wash, with the title, the event count, Create Event, notifications and the
 * profile menu. On phones Create Event floats at the bottom right instead,
 * in reach of the thumb; `floatingCreate` says whether to show it there. In
 * the installed app on an iPhone the scene runs behind the status bar.
 *
 * The header isn't a stacking context: the scene stays under the tabs that
 * overlap it, and the profile menu opens over them.
 */
export function AllEventsHeader({ total, floatingCreate = true }) {
  const ref = useRef(null)

  function follow(event) {
    const el = ref.current
    if (!el || !canParallax()) return
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--px', (((event.clientX - rect.left) / rect.width - 0.5) * 2).toFixed(3))
    el.style.setProperty('--py', (((event.clientY - rect.top) / rect.height - 0.5) * 2).toFixed(3))
  }

  function settle() {
    ref.current?.style.setProperty('--px', '0')
    ref.current?.style.setProperty('--py', '0')
  }

  return (
    <header
      ref={ref}
      onPointerMove={follow}
      onPointerLeave={settle}
      data-top="photo"
      className="relative px-4 pt-[max(1.5rem,calc(var(--safe-top)+0.75rem))] pb-14 text-white sm:px-7 sm:pt-8 sm:pb-16"
    >
      <div className="absolute inset-0 isolate overflow-hidden bg-storm-gray-deep sm:rounded-3xl" aria-hidden="true">
        <div className="absolute inset-0 animate-ken-burns">
          <ScenicArt
            seed="eventsplit-all-events"
            mood="dusk"
            animated
            align="center"
            width={900}
            className="size-full"
          />
        </div>
        <div className="absolute inset-0 bg-linear-to-r from-storm-gray-deep/85 via-storm-gray-deep/40 to-storm-gray-deep/5" />
      </div>

      <div className="relative z-30 flex items-start gap-3 sm:gap-4" data-surface="dark">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/12 text-sun-yellow shadow-lg ring-1 ring-white/25 backdrop-blur-md max-[22rem]:hidden sm:size-14">
          <CalendarDays className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl leading-tight font-extrabold tracking-tight sm:text-3xl">All Events</h1>
          <p className="mt-0.5 text-sm text-balance text-pale-sky sm:text-base">Your trips, tours and events</p>
          {total > 0 && (
            <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold ring-1 ring-white/20 backdrop-blur-md">
              <span className="size-1.5 rounded-full bg-sun-yellow" aria-hidden="true" />
              {total} {total === 1 ? 'event' : 'events'}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <ButtonLink
            to="/events/create"
            icon={Plus}
            className={cn(
              'max-sm:fixed max-sm:right-4 max-sm:bottom-[max(1rem,env(safe-area-inset-bottom))] max-sm:h-13! max-sm:rounded-full! max-sm:px-5! max-sm:shadow-xl!',
              !floatingCreate && 'max-sm:hidden',
            )}
          >
            Create Event
          </ButtonLink>
          <NotificationsLink glass />
          <AccountMenu glass />
        </div>
      </div>
    </header>
  )
}
