import { ArrowLeft, Bell, Download, LogOut, PanelLeftClose, PanelLeftOpen, Settings, UserRound } from 'lucide-react'
import { NavLink } from 'react-router'
import { toast } from 'sonner'
import { Avatar } from '@/components/common/Avatar'
import { EventTypeIcon } from '@/components/common/EventCover'
import { Logo } from '@/components/common/Logo'
import { Menu } from '@/components/common/Menu'
import { StatusBadge } from '@/components/common/StatusBadge'
import { eventTypeLabel } from '@/config/constants'
import { EVENT_NAV, eventMenuFor, eventPath } from '@/config/navigation'
import { useEventMembership } from '@/context/eventMembershipContext'
import { useInstallPrompt } from '@/features/offline/installPrompt'
import { useAuth } from '@/hooks/useAuth'
import { displayNameFor, useProfile } from '@/hooks/useProfile'
import { useSignOut } from '@/hooks/useSignOut'
import { cn } from '@/utils/cn'
import { NAV_ITEM_STYLES } from './navStyles'

function UserMenu({ collapsed }) {
  const { user } = useAuth()
  const { data: profile } = useProfile()
  const name = displayNameFor(profile, user)
  const installer = useInstallPrompt()

  async function install() {
    const outcome = await installer.install()
    if (outcome === 'accepted') toast.success('EventSplit is installed. Open it from your home screen or app list.')
  }

  return (
    <Menu
      align="left"
      placement="top"
      triggerLabel={`Account menu for ${name}`}
      triggerClassName={cn('w-full', collapsed ? 'justify-center px-0' : 'px-2')}
      className="w-full"
      trigger={
        <>
          <Avatar name={name} src={profile?.avatar_url} size="sm" />
          {!collapsed && (
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate text-sm font-medium text-ink">{name}</span>
              {user?.email && <span className="block truncate text-xs text-ink-muted">{user.email}</span>}
            </span>
          )}
        </>
      }
      items={[
        { key: 'profile', label: 'Profile', icon: UserRound, to: '/profile' },
        { key: 'notifications', label: 'Notifications', icon: Bell, to: '/notifications' },
        { key: 'settings', label: 'App settings', icon: Settings, to: '/settings' },
        ...(installer.state === 'available'
          ? [{ key: 'install', label: 'Install app', icon: Download, onSelect: install }]
          : []),
      ]}
    />
  )
}

function SidebarLink({ to, icon: Icon, label, collapsed, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        cn(
          NAV_ITEM_STYLES.sidebar(isActive, collapsed),
          isActive &&
            'before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-r before:bg-brand-strong',
        )
      }
    >
      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
      <span className={cn(collapsed && 'sr-only')}>{label}</span>
    </NavLink>
  )
}

/**
 * The event workspace's sidebar (tablets and up): logo, the event (name,
 * category, status), the five destinations, the secondary pages (organizer
 * settings, reports, activity), then the user, "All Events" and Logout.
 * `collapsed` shows icons only. Phones use EventBottomNav and EventMenu.
 */
export function EventSidebar({ collapsed = false, onToggle }) {
  const membership = useEventMembership()
  const { event } = membership
  const { signOut, pending } = useSignOut()
  const more = eventMenuFor(membership.role).filter((item) => item.key !== 'edit')
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={cn('flex h-16 shrink-0 items-center border-b border-line', collapsed ? 'justify-center' : 'px-5')}
      >
        <Logo compact={collapsed} />
      </div>

      <div className={cn('shrink-0 border-b border-line', collapsed ? 'flex justify-center py-3' : 'px-4 py-4')}>
        <div
          className={cn('flex min-w-0 items-center gap-3', collapsed && 'justify-center')}
          title={collapsed ? event.name : undefined}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand-strong">
            <EventTypeIcon eventType={event.event_type} className="size-5" />
          </span>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{event.name}</p>
              <p className="flex items-center gap-2 text-xs text-ink-muted">
                <span className="truncate">{eventTypeLabel(event.event_type)}</span>
                <StatusBadge kind="event" status={event.status} />
              </p>
            </div>
          )}
        </div>
      </div>

      <nav aria-label="Event" className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
        <ul className="space-y-0.5">
          {EVENT_NAV.map((item) => (
            <li key={item.key}>
              <SidebarLink
                to={eventPath(event.id, item.path)}
                icon={item.icon}
                label={item.label}
                collapsed={collapsed}
              />
            </li>
          ))}
        </ul>
        {collapsed ? (
          <hr className="mx-3 my-3 border-line" />
        ) : (
          <p className="mt-5 mb-1 px-3 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">More</p>
        )}
        <ul className="space-y-0.5">
          {more.map((item) => (
            <li key={item.key}>
              <SidebarLink
                to={eventPath(event.id, item.path.split('#')[0])}
                icon={item.icon}
                label={item.label}
                collapsed={collapsed}
              />
            </li>
          ))}
        </ul>
      </nav>

      <div className="shrink-0 space-y-1 border-t border-line p-2">
        <UserMenu collapsed={collapsed} />
        <NavLink
          to="/"
          title={collapsed ? 'All Events' : undefined}
          className={NAV_ITEM_STYLES.sidebar(false, collapsed)}
        >
          <ArrowLeft className="size-[18px] shrink-0" aria-hidden="true" />
          <span className={cn(collapsed && 'sr-only')}>All Events</span>
        </NavLink>
        <button
          type="button"
          onClick={signOut}
          disabled={pending}
          title={collapsed ? 'Logout' : undefined}
          className={cn(NAV_ITEM_STYLES.sidebar(false, collapsed), 'w-full text-pay hover:text-pay')}
        >
          <LogOut className="size-[18px] shrink-0" aria-hidden="true" />
          <span className={cn(collapsed && 'sr-only')}>{pending ? 'Logging out…' : 'Logout'}</span>
        </button>
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            className={cn(NAV_ITEM_STYLES.sidebar(false, collapsed), 'w-full')}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-[18px] shrink-0" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-[18px] shrink-0" aria-hidden="true" />
            )}
            {!collapsed && <span>Collapse</span>}
          </button>
        )}
      </div>
    </div>
  )
}
