import { cn } from '@/utils/cn'

/** Shared input styling for every form control. */
export function controlClasses(hasError, className) {
  return cn(
    'block w-full min-h-11 rounded-lg border bg-card px-3 text-sm text-ink shadow-xs placeholder:text-ink-muted/70',
    'transition-[border-color,box-shadow] duration-150 focus:outline-none focus-visible:border-brand-strong focus-visible:ring-3 focus-visible:ring-brand/25 focus-visible:outline-none',
    'disabled:cursor-not-allowed disabled:bg-canvas disabled:text-ink-muted',
    hasError ? 'border-pay' : 'border-line-strong/70 hover:border-steel-blue',
    className,
  )
}

/** Ids that tie a control to its hint and error text for screen readers. */
export function fieldAria(id, { error, hint }) {
  const describedBy = [error ? `${id}-error` : null, hint && !error ? `${id}-hint` : null].filter(Boolean)
  return {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy.length ? describedBy.join(' ') : undefined,
  }
}
