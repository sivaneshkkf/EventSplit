import { NavLink, useLocation } from 'react-router'
import { EVENT_NAV, eventPath, eventSectionFor } from '@/config/navigation'
import { cn } from '@/utils/cn'
import { NAV_ITEM_STYLES } from './navStyles'

/**
 * The event workspace's phone navigation: the five destinations in workflow
 * order (Overview, Members, Collections, Expenses, Split) in a rounded dark
 * glass bar that floats over the page, above the home indicator (safe area),
 * with a thin yellow outline and two lights running around it. A sun yellow
 * capsule marks the active one and slides to the next (it goes away on the "⋯"
 * menu's pages). Each target is 56px high; the active link also has a bold
 * label and aria-current.
 */
export function EventBottomNav({ eventId }) {
  const { pathname } = useLocation()
  const section = eventSectionFor(pathname, eventId)
  const active = EVENT_NAV.findIndex((item) => item.key === section?.key)

  return (
    <nav
      data-print="hide"
      aria-label="Event sections"
      className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 px-2 min-[360px]:px-3 md:hidden"
    >
      <div data-surface="dark" className="glass-bar pointer-events-auto relative mx-auto max-w-md rounded-full p-1">
        <span aria-hidden="true" className="neon-chase neon-chase-glow" />
        <span aria-hidden="true" className="neon-chase neon-chase-glow neon-chase-opposite" />
        <span aria-hidden="true" className="neon-chase" />
        <span aria-hidden="true" className="neon-chase neon-chase-opposite" />
        <div className="relative">
          <span
            aria-hidden="true"
            style={{ transform: `translateX(${Math.max(active, 0) * 100}%)` }}
            className={cn(
              'absolute inset-y-0 left-0 w-1/5 rounded-full bg-sun-yellow shadow-sm transition-[transform,opacity] duration-300 ease-out-soft',
              active < 0 && 'opacity-0',
            )}
          />
          <ul className="relative flex">
            {EVENT_NAV.map((item) => (
              <li key={item.key} className="flex min-w-0 flex-1">
                <NavLink
                  to={eventPath(eventId, item.path)}
                  className={({ isActive }) => NAV_ITEM_STYLES.bottom(isActive)}
                >
                  <item.icon
                    className="size-5 shrink-0 transition-transform duration-200 group-active/nav:scale-90"
                    aria-hidden="true"
                  />
                  <span className="max-w-full truncate">{item.shortLabel ?? item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </nav>
  )
}
