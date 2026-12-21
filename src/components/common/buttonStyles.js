import { cn } from '@/utils/cn'

// A short press (scale) and colour/shadow transitions; "reduce motion" turns them off (index.css).
const BASE =
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium ' +
  'transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out ' +
  'active:scale-[0.98] ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-strong ' +
  'disabled:cursor-not-allowed disabled:opacity-60'

const VARIANTS = {
  // Sun yellow under storm gray text (8.6:1), a deeper yellow on hover.
  primary: 'bg-sun-yellow font-semibold text-storm-gray shadow-sm hover:bg-sun-yellow-deep hover:shadow-md',
  secondary: 'border border-line bg-card text-ink shadow-xs hover:border-line-strong hover:bg-canvas',
  ghost: 'text-ink-muted hover:bg-canvas hover:text-ink',
  danger: 'bg-pay text-white shadow-sm hover:bg-pay/90',
  // For buttons on the dark storm gray surfaces (hero cards).
  light: 'bg-white text-storm-gray shadow-sm hover:bg-pale-sky',
}

// md/lg/icon are 44px+ so they meet the mobile touch-target size.
const SIZES = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-4 text-sm',
  lg: 'h-12 px-5 text-base',
  icon: 'size-11',
}

export function buttonClasses({ variant = 'primary', size = 'md', fullWidth = false, className } = {}) {
  return cn(BASE, VARIANTS[variant], SIZES[size], fullWidth && 'w-full', className)
}
