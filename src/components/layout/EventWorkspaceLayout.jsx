import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { eventPath, eventSectionFor } from '@/config/navigation'
import { useEventMembership } from '@/context/eventMembershipContext'
import { AllEventsDialog } from '@/features/event-management/allEvents/AllEventsDialog'
import { useAllEventsDialog } from '@/hooks/useAllEventsDialog'
import { cn } from '@/utils/cn'
import { EventBottomNav } from './EventBottomNav'
import { EventMenu } from './EventMenu'
import { EventSidebar } from './EventSidebar'
import { OfflineBanner } from './OfflineBanner'
import { TopBar } from './TopBar'

const STORAGE_KEY = 'eventsplit.workspaceSidebarCollapsed'

function initialCollapsed() {
  if (typeof window === 'undefined') return false
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved !== null) return saved === 'true'
  } catch {
    // Private mode: fall through to the default.
  }
  return window.innerWidth < 1024
}

/** All Events (phones: opens the popup to switch events), then the event's name and the section. */
function HeaderStart({ event, section, onAllEvents }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <button
        type="button"
        onClick={onAllEvents}
        aria-label="All Events"
        aria-haspopup="dialog"
        className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-canvas md:hidden"
      >
        <ArrowLeft className="size-5" aria-hidden="true" />
      </button>
      <div className="min-w-0">
        <Link
          to={eventPath(event.id)}
          className="block truncate text-sm font-semibold text-ink hover:underline sm:text-base"
        >
          {event.name}
        </Link>
        {section && <p className="truncate text-xs text-ink-muted md:hidden">{section.label}</p>}
      </div>
    </div>
  )
}

/**
 * The event workspace (/events/:eventId/*), mobile-first:
 *  - phones: a header (All Events, the event's name, the "⋯" event
 *    menu, notifications, profile) and a fixed bottom bar with the five
 *    destinations; the page leaves room for the bar and the safe area.
 *  - from `md`: the same five destinations in a collapsible sidebar.
 * Pages without a title of their own get one here; the overview draws its own.
 * The header's back arrow and the sidebar's "All Events" open the All Events
 * popup (a photo gallery of your events) to switch to another event.
 */
export function EventWorkspaceLayout() {
  const { event } = useEventMembership()
  const { pathname } = useLocation()
  const [collapsed, setCollapsed] = useState(initialCollapsed)
  const section = eventSectionFor(pathname, event.id)
  const atSectionRoot = section && pathname.replace(/\/$/, '') === eventPath(event.id, section.path)
  const showTitle = atSectionRoot && section.key !== 'overview'
  const allEvents = useAllEventsDialog()

  function toggle() {
    setCollapsed((value) => {
      try {
        window.localStorage.setItem(STORAGE_KEY, String(!value))
      } catch {
        // Not remembered in private mode.
      }
      return !value
    })
  }

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-card px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      <aside
        data-print="hide"
        aria-label="Event navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-30 hidden border-r border-line bg-card transition-[width] duration-200 md:block',
          collapsed ? 'w-16' : 'w-64',
        )}
      >
        <EventSidebar collapsed={collapsed} onToggle={toggle} onAllEvents={allEvents.show} />
      </aside>

      <div
        data-print="flat"
        className={cn(
          'flex min-h-dvh min-w-0 flex-col transition-[padding] duration-200',
          collapsed ? 'md:pl-16' : 'md:pl-64',
        )}
      >
        <TopBar
          start={<HeaderStart event={event} section={section} onAllEvents={allEvents.show} />}
          actions={<EventMenu />}
        />
        <OfflineBanner />
        <main
          id="main"
          data-print="flat"
          className="min-w-0 flex-1 px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 md:pb-12 lg:px-8"
        >
          {/* Keyed by section, so switching sections fades the new one in. */}
          <div key={section?.key ?? pathname} className="mx-auto w-full max-w-5xl animate-page-in">
            {showTitle && (
              <h1
                className="mb-5 flex items-center gap-2.5 text-xl font-bold tracking-tight text-ink sm:text-2xl"
                data-print="hide"
              >
                {section.icon && (
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-storm-gray text-sun-yellow shadow-sm sm:size-10">
                    <section.icon className="size-5" aria-hidden="true" />
                  </span>
                )}
                {section.label}
              </h1>
            )}
            <Outlet />
          </div>
        </main>
      </div>

      <EventBottomNav eventId={event.id} />
      <AllEventsDialog open={allEvents.open} onClose={allEvents.close} />
    </div>
  )
}
