import { NavLink } from 'react-router'
import { EVENT_NAV, eventPath } from '@/config/navigation'
import { BottomNavIcon } from './BottomNavIcon'
import { NAV_ITEM_STYLES } from './navStyles'

/**
 * The event workspace's phone navigation: the five destinations in workflow
 * order (Overview, Members, Collections, Expenses, Split), fixed to the
 * bottom above the home indicator (safe area). Each target is at least 56px
 * high; the active one is marked by a filled sun yellow icon pill, a bold
 * label and aria-current.
 */
export function EventBottomNav({ eventId }) {
  return (
    <nav
      data-print="hide"
      aria-label="Event sections"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/90 pb-safe shadow-[0_-6px_20px_-12px_rgb(6_20_27/0.18)] backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto flex max-w-xl">
        {EVENT_NAV.map((item) => {
          return (
            <li key={item.key} className="flex min-w-0 flex-1">
              <NavLink
                to={eventPath(eventId, item.path)}
                className={({ isActive }) => NAV_ITEM_STYLES.bottom(isActive)}
              >
                {({ isActive }) => (
                  <>
                    <BottomNavIcon icon={item.icon} active={isActive} />
                    <span className="max-w-full truncate">{item.shortLabel ?? item.label}</span>
                  </>
                )}
              </NavLink>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
