import { ArrowLeft } from 'lucide-react'
import { Link, Outlet, useLocation } from 'react-router'
import { LogoMark } from '@/components/common/Logo'
import { OfflineBanner } from './OfflineBanner'
import { SkipLink } from './SkipLink'
import { TopBar } from './TopBar'

/**
 * The account pages opened from All Events (create event, notifications,
 * profile): a top bar with the way back to All Events, notifications and the
 * profile menu. All Events (AllEventsPage) and the event workspace
 * (EventWorkspaceLayout) have their own layouts. The main column is min-w-0
 * so wide content can never push the page sideways.
 */
export function MainLayout() {
  const { pathname } = useLocation()
  return (
    <div className="flex min-h-dvh min-w-0 flex-col" data-print="flat">
      <SkipLink />
      <TopBar
        start={
          <Link
            to="/"
            className="-ml-2 flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-2 font-semibold tracking-tight text-ink hover:bg-canvas"
          >
            <ArrowLeft className="size-5 shrink-0" aria-hidden="true" />
            <LogoMark className="size-7" />
            <span className="truncate">All Events</span>
          </Link>
        }
      />
      <OfflineBanner />
      <main
        id="main"
        data-print="flat"
        className="min-w-0 flex-1 px-4 pt-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8"
      >
        {/* Keyed by page, so each page fades in once when you open it. */}
        <div key={pathname} className="mx-auto w-full max-w-7xl animate-page-in">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
