import { useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { cn } from '@/utils/cn'
import { MobileBottomNav } from './MobileBottomNav'
import { OfflineBanner } from './OfflineBanner'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'

const STORAGE_KEY = 'eventsplit.sidebarCollapsed'

function initialCollapsed() {
  if (typeof window === 'undefined') return false
  const saved = window.localStorage.getItem(STORAGE_KEY)
  if (saved !== null) return saved === 'true'
  // Tablets start collapsed (icons only); desktops start expanded.
  return window.innerWidth < 1024
}

/**
 * Main layout: the landing page and the account pages (create event,
 * notifications, settings, profile). Events open in their own workspace
 * (EventWorkspaceLayout). Signed-in app shell. Phones: top bar + bottom navigation. Tablets and up:
 * collapsible sidebar + top bar. The main column is min-w-0 so wide content
 * can never push the page sideways.
 */
export function MainLayout() {
  const [collapsed, setCollapsed] = useState(initialCollapsed)
  const { pathname } = useLocation()

  function toggle() {
    setCollapsed((value) => {
      window.localStorage.setItem(STORAGE_KEY, String(!value))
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
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <div
        data-print="flat"
        className={cn(
          'flex min-h-dvh min-w-0 flex-col transition-[padding] duration-200',
          collapsed ? 'md:pl-16' : 'md:pl-64',
        )}
      >
        <TopBar />
        <OfflineBanner />
        <main id="main" data-print="flat" className="min-w-0 flex-1 px-4 pt-5 pb-28 sm:px-6 md:pb-10 lg:px-8">
          {/* Keyed by page, so each page fades in once when you open it. */}
          <div key={pathname} className="mx-auto w-full max-w-7xl animate-page-in">
            <Outlet />
          </div>
        </main>
      </div>
      <MobileBottomNav />
    </div>
  )
}
