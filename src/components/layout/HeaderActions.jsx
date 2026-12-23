import { Bell, ChevronDown, Download, LogOut, Settings, UserRound } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Avatar } from '@/components/common/Avatar'
import { Menu } from '@/components/common/Menu'
import { SETTINGS_PATH } from '@/config/navigation'
import { useInstallPrompt } from '@/features/offline/installPrompt'
import { useAuth } from '@/hooks/useAuth'
import { useUnreadCount } from '@/hooks/useNotifications'
import { displayNameFor, useProfile } from '@/hooks/useProfile'
import { useSignOut } from '@/hooks/useSignOut'
import { cn } from '@/utils/cn'

/** The round glass look of buttons on the All Events header. `!` wins over the base styles they share. */
const GLASS = 'bg-white/12 ring-1 ring-white/25 backdrop-blur-md hover:bg-white/25!'

/** The bell with its unread count, opening the notifications page. `glass`: on the All Events header. */
export function NotificationsLink({ glass = false }) {
  const unread = useUnreadCount().data ?? 0
  return (
    <Link
      to="/notifications"
      aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      className={cn(
        'relative flex size-11 shrink-0 items-center justify-center transition-colors',
        glass ? cn('rounded-full text-white', GLASS) : 'rounded-lg text-ink-muted hover:bg-canvas hover:text-ink',
      )}
    >
      <Bell className="size-5" aria-hidden="true" />
      {unread > 0 && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[0.6875rem] leading-none font-semibold',
            glass
              ? '-top-0.5 -right-0.5 bg-sun-yellow text-storm-gray'
              : 'top-1.5 right-1.5 bg-brand-strong text-white',
          )}
        >
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  )
}

/** The profile menu: profile, settings, install and sign out. `glass`: on the All Events header (avatar only). */
export function AccountMenu({ glass = false }) {
  const { user } = useAuth()
  const { data: profile } = useProfile()
  const { signOut, pending } = useSignOut()
  const installer = useInstallPrompt()
  const name = displayNameFor(profile, user)

  async function install() {
    const outcome = await installer.install()
    if (outcome === 'accepted') toast.success('EventSplit is installed. Open it from your home screen or app list.')
  }

  return (
    <Menu
      triggerLabel={`Account menu for ${name}`}
      triggerClassName={glass ? cn('size-11 justify-center rounded-full! px-0!', GLASS) : undefined}
      trigger={
        glass ? (
          <Avatar name={name} src={profile?.avatar_url} size="sm" className="bg-pale-sky! text-storm-gray!" />
        ) : (
          <>
            <Avatar name={name} src={profile?.avatar_url} size="sm" />
            <span className="hidden max-w-40 truncate text-sm font-medium text-ink sm:block">{name}</span>
            <ChevronDown className="hidden size-4 text-ink-muted sm:block" aria-hidden="true" />
          </>
        )
      }
      items={[
        { key: 'profile', label: 'Profile', icon: UserRound, to: '/profile' },
        { key: 'settings', label: 'Settings', icon: Settings, to: SETTINGS_PATH },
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
  )
}
