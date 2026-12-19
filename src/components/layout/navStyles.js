import { cn } from '@/utils/cn'

/** Shared look of navigation entries in the sidebars, the bottom bar and the "More" sheet. */
export const NAV_ITEM_STYLES = {
  sidebar: (active, collapsed) =>
    cn(
      'relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
      collapsed && 'justify-center px-0',
      active ? 'bg-brand/10 text-brand-strong' : 'text-ink-muted hover:bg-canvas hover:text-ink',
    ),
  bottom: (active) =>
    cn(
      'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium',
      active ? 'text-brand-strong' : 'text-ink-muted hover:text-ink',
    ),
  sheet: (active) =>
    cn(
      'flex min-h-12 items-center gap-3 rounded-lg px-3 text-sm font-medium',
      active ? 'bg-brand/10 text-brand-strong' : 'text-ink hover:bg-canvas',
    ),
}
