import { cn } from '@/utils/cn'

/**
 * Shared look of navigation entries in the sidebars, the phone's floating bar
 * and the "More" sheet. The active entry is sun yellow under storm gray text:
 * a filled pill in the sidebars; at the bottom, a bold label over the capsule
 * that EventBottomNav slides. The other labels there are full white on the
 * dark glass, so they stay readable whatever scrolls behind it.
 */
export const NAV_ITEM_STYLES = {
  sidebar: (active, collapsed) =>
    cn(
      'relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-[color,background-color,box-shadow] duration-200',
      collapsed && 'justify-center px-0',
      active
        ? 'bg-sun-yellow font-semibold text-storm-gray shadow-sm'
        : 'text-ink-muted hover:bg-canvas hover:text-ink',
    ),
  bottom: (active) =>
    cn(
      'group/nav flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] transition-colors duration-200 min-[360px]:text-[11px]',
      active ? 'font-semibold text-storm-gray' : 'font-medium text-white',
    ),
  sheet: (active) =>
    cn(
      'flex min-h-12 items-center gap-3 rounded-lg px-3 text-sm font-medium',
      active ? 'bg-sun-yellow/35 font-semibold text-storm-gray' : 'text-ink hover:bg-canvas',
    ),
}
