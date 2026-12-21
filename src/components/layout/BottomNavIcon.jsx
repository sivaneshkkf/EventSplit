import { cn } from '@/utils/cn'

/**
 * The icon of a bottom-bar entry, in a pill that fills with the slate-blue
 * gradient when the entry is active (and tints on press otherwise).
 */
export function BottomNavIcon({ icon: Icon, active }) {
  return (
    <span
      className={cn(
        'flex h-8 w-12 items-center justify-center rounded-full transition-[background-color,color,box-shadow,transform] duration-200',
        active
          ? 'bg-gradient-primary text-white shadow-sm'
          : 'group-hover/nav:bg-canvas group-active/nav:scale-95 group-active/nav:bg-light-grey/60',
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
    </span>
  )
}
