import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Logo } from '@/components/common/Logo'
import { MAIN_NAV } from '@/config/navigation'
import { cn } from '@/utils/cn'
import { NavItemLink } from './NavItemLink'

/** Desktop/tablet sidebar (hidden below `md`, where the bottom bar takes over). */
export function Sidebar({ collapsed, onToggle }) {
  return (
    <aside
      data-print="hide"
      className={cn(
        'fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-card transition-[width] duration-200 md:flex',
        collapsed ? 'w-16' : 'w-64',
      )}
    >
      <div
        className={cn('flex h-16 shrink-0 items-center border-b border-line', collapsed ? 'justify-center' : 'px-5')}
      >
        <Logo compact={collapsed} />
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto px-2 py-4">
        <ul className="space-y-1">
          {MAIN_NAV.map((item) => (
            <li key={item.key}>
              <NavItemLink item={item} collapsed={collapsed} />
            </li>
          ))}
        </ul>
      </nav>

      <div className="border-t border-line p-2">
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          className={cn(
            'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-ink-muted hover:bg-canvas hover:text-ink',
            collapsed && 'justify-center px-0',
          )}
        >
          {collapsed ? (
            <PanelLeftOpen className="size-[18px]" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="size-[18px]" aria-hidden="true" />
          )}
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  )
}
