import { Bell, ChevronDown, Download, LogOut, Settings, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { Link } from 'react-router'
import { Avatar } from '@/components/common/Avatar'
import { LogoMark } from '@/components/common/Logo'
import { Menu } from '@/components/common/Menu'
import { useAuth } from '@/hooks/useAuth'
import { displayNameFor, useProfile } from '@/hooks/useProfile'
import { useInstallPrompt } from '@/features/offline/installPrompt'
import { useUnreadCount } from '@/hooks/useNotifications'
import { useSignOut } from '@/hooks/useSignOut'
import { HeaderSearch } from './HeaderSearch'

/**
 * Top navigation: logo (phones only; the sidebar shows it on larger
 * screens), event search (from `sm` up; phones use the search on the event
 * list), notifications and the profile menu. The event workspace passes
 * `start` (its back link and event name) in place of the logo and search,
 * and `actions` (the event menu) before the notifications.
 */
export function TopBar({ start, actions }) {
  const { user } = useAuth()
  const { data: profile } = useProfile()
  const { signOut, pending } = useSignOut()
  const name = displayNameFor(profile, user)
  const installer = useInstallPrompt()
  const unread = useUnreadCount().data ?? 0

  async function install() {
    const outcome = await installer.install()
    if (outcome === 'accepted') toast.success('EventSplit is installed. Open it from your home screen or app list.')
  }

  return (
    <header
      data-print="hide"
      className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-card/85 px-4 backdrop-blur-md md:px-6"
    >
      {start ?? (
        <>
          <Link to="/" className="flex items-center gap-2 font-semibold md:hidden" aria-label="EventSplit home">
            <LogoMark className="size-7" />
            <span className="tracking-tight">EventSplit</span>
          </Link>
          <HeaderSearch className="hidden w-full max-w-sm sm:block" />
        </>
      )}

      <div className="ml-auto flex shrink-0 items-center gap-1">
        {actions}
        <Link
          to="/notifications"
          aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
          className="relative flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink"
        >
          <Bell className="size-5" aria-hidden="true" />
          {unread > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-brand-strong px-1 text-[0.6875rem] leading-none font-semibold text-white"
            >
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </Link>

        <Menu
          triggerLabel={`Account menu for ${name}`}
          trigger={
            <>
              <Avatar name={name} src={profile?.avatar_url} size="sm" />
              <span className="hidden max-w-40 truncate text-sm font-medium text-ink sm:block">{name}</span>
              <ChevronDown className="hidden size-4 text-ink-muted sm:block" aria-hidden="true" />
            </>
          }
          items={[
            { key: 'profile', label: 'Profile', icon: UserRound, to: '/profile' },
            { key: 'settings', label: 'Settings', icon: Settings, to: '/settings' },
            ...(installer.state === 'available'
              ? [{ key: 'install', label: 'Install app', icon: Download, onSelect: install }]
              : []),
            {
              key: 'sign-out',
              label: pending ? 'Signing out…' : 'Sign out',
              icon: LogOut,
              tone: 'danger',
              onSelect: signOut,
            },
          ]}
        />
      </div>
    </header>
  )
}
