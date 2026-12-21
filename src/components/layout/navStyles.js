import { cn } from '@/utils/cn'

/**
 * Shared look of navigation entries in the sidebars, the bottom bars and the
 * "More" sheet. The active entry is slate blue: a gradient pill in the
 * sidebars, a filled icon pill (BottomNavIcon) and a bold label at the bottom.
 */
export const NAV_ITEM_STYLES = {
  sidebar: (active, collapsed) =>
    cn(
      'relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-[color,background-color,box-shadow] duration-200',
      collapsed && 'justify-center px-0',
      active ? 'bg-gradient-primary text-white shadow-sm' : 'text-ink-muted hover:bg-canvas hover:text-ink',
    ),
  bottom: (active) =>
    cn(
      'group/nav flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[11px] transition-colors duration-200',
      active ? 'font-semibold text-brand-strong' : 'font-medium text-ink-muted hover:text-ink',
    ),
  sheet: (active) =>
    cn(
      'flex min-h-12 items-center gap-3 rounded-lg px-3 text-sm font-medium',
      active ? 'bg-brand/10 text-brand-strong' : 'text-ink hover:bg-canvas',
    ),
}
