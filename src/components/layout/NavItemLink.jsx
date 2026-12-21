import { Link, useLocation } from 'react-router'
import { isNavItemActive } from '@/config/navigation'
import { cn } from '@/utils/cn'
import { BottomNavIcon } from './BottomNavIcon'
import { NAV_ITEM_STYLES } from './navStyles'

/** One global navigation entry (main layout): sidebar, bottom bar or "More" sheet. */
export function NavItemLink({ item, variant = 'sidebar', collapsed = false, onNavigate }) {
  const { pathname } = useLocation()
  const active = isNavItemActive(item, pathname)
  const Icon = item.icon

  return (
    <Link
      to={item.to}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      className={NAV_ITEM_STYLES[variant](active, collapsed)}
      onClick={onNavigate}
    >
      {variant === 'bottom' ? (
        <BottomNavIcon icon={Icon} active={active} />
      ) : (
        <Icon className="size-[18px] shrink-0" aria-hidden="true" />
      )}
      <span className={cn(collapsed && 'sr-only', variant === 'bottom' && 'max-w-full truncate')}>
        {variant === 'bottom' ? (item.shortLabel ?? item.label) : item.label}
      </span>
    </Link>
  )
}
