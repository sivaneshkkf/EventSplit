import { ChevronRight, Menu as MenuIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { Drawer } from '@/components/modals/Drawer'
import { eventPath, eventSectionFor } from '@/config/navigation'
import { useEventMembership } from '@/context/eventMembershipContext'
import { cn } from '@/utils/cn'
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

/** Menu button (phones) and breadcrumb: All Events › event › section. */
function HeaderStart({ event, section, onOpenMenu, menuOpen }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Open event menu"
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-canvas md:hidden"
      >
        <MenuIcon className="size-5" aria-hidden="true" />
      </button>
      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="flex min-w-0 items-center gap-1.5 text-sm">
          <li className="hidden shrink-0 sm:block">
            <Link to="/" className="text-ink-muted hover:text-ink hover:underline">
              All Events
            </Link>
          </li>
          <li className="hidden shrink-0 sm:block" aria-hidden="true">
            <ChevronRight className="size-4 text-ink-muted" />
          </li>
          <li className="min-w-0">
            <Link
              to={eventPath(event.id)}
              className={cn(
                'block truncate font-medium hover:underline',
                section && section.key !== 'dashboard' ? 'text-ink-muted' : 'text-ink',
              )}
            >
              {event.name}
            </Link>
          </li>
          {section && section.key !== 'dashboard' && (
            <>
              <li className="shrink-0" aria-hidden="true">
                <ChevronRight className="size-4 text-ink-muted" />
              </li>
              <li className="shrink-0 truncate font-medium text-ink" aria-current="page">
                {section.label}
              </li>
            </>
          )}
        </ol>
      </nav>
    </div>
  )
}

/**
 * The event workspace (/events/:eventId/*): the event's own sidebar
 * (persistent and collapsible from `md`, a slide-out drawer on phones), a top
 * header with the breadcrumb, notifications and profile, and the section's
 * page. Section pages without a title of their own get one here; the
 * dashboard draws its own header. Global statistics are not shown here.
 */
export function EventWorkspaceLayout() {
  const { event } = useEventMembership()
  const { pathname } = useLocation()
  const [collapsed, setCollapsed] = useState(initialCollapsed)
  const [menuOpen, setMenuOpen] = useState(false)
  const section = eventSectionFor(pathname, event.id)
  const atSectionRoot = section && pathname.replace(/\/$/, '') === eventPath(event.id, section.path)
  const showTitle = atSectionRoot && section.key !== 'dashboard'

  // The drawer is for phones: close it if the window grows to the sidebar's width.
  useEffect(() => {
    if (!menuOpen || typeof window.matchMedia !== 'function') return undefined
    const query = window.matchMedia('(min-width: 768px)')
    const onChange = (e) => e.matches && setMenuOpen(false)
    query.addEventListener?.('change', onChange)
    return () => query.removeEventListener?.('change', onChange)
  }, [menuOpen])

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
        <EventSidebar collapsed={collapsed} onToggle={toggle} />
      </aside>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} label={`${event.name} menu`} className="md:hidden">
        <EventSidebar onNavigate={() => setMenuOpen(false)} />
      </Drawer>

      <div
        data-print="flat"
        className={cn(
          'flex min-h-dvh min-w-0 flex-col transition-[padding] duration-200',
          collapsed ? 'md:pl-16' : 'md:pl-64',
        )}
      >
        <TopBar
          start={
            <HeaderStart event={event} section={section} menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />
          }
        />
        <OfflineBanner />
        <main id="main" data-print="flat" className="min-w-0 flex-1 px-4 pt-5 pb-12 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">
            {showTitle && (
              <div className="mb-6 min-w-0" data-print="hide">
                <p className="mb-1 truncate text-xs font-medium tracking-wide text-ink-muted uppercase">{event.name}</p>
                <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">{section.label}</h1>
              </div>
            )}
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
