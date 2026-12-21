import { NavLink } from 'react-router'
import { EVENT_NAV, eventPath } from '@/config/navigation'
import { cn } from '@/utils/cn'

/**
 * The event workspace's phone navigation: the five destinations in workflow
 * order (Overview, Members, Collections, Expenses, Split), fixed to the
 * bottom above the home indicator (safe area). Each target is at least 56px
 * high; the active one is marked by colour, weight, a bar and aria-current.
 */
export function EventBottomNav({ eventId }) {
  return (
    <nav
      data-print="hide"
      aria-label="Event sections"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 pb-safe backdrop-blur md:hidden"
    >
      <ul className="mx-auto flex max-w-xl">
        {EVENT_NAV.map((item) => {
          const Icon = item.icon
          return (
            <li key={item.key} className="flex min-w-0 flex-1">
              <NavLink
                to={eventPath(eventId, item.path)}
                className={({ isActive }) =>
                  cn(
                    'relative flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-medium transition-colors',
                    isActive
                      ? 'font-semibold text-brand-strong before:absolute before:inset-x-3 before:top-0 before:h-0.5 before:rounded-b before:bg-brand-strong'
                      : 'text-ink-muted hover:text-ink',
                  )
                }
              >
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="max-w-full truncate">{item.shortLabel ?? item.label}</span>
              </NavLink>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
