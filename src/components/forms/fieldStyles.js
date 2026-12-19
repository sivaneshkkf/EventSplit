import { cn } from '@/utils/cn'

/** Shared input styling for every form control. */
export function controlClasses(hasError, className) {
  return cn(
    'block w-full min-h-11 rounded-lg border bg-card px-3 text-sm text-ink placeholder:text-ink-muted/70',
    'transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none',
    'disabled:cursor-not-allowed disabled:bg-canvas disabled:text-ink-muted',
    hasError ? 'border-pay' : 'border-line hover:border-ink-muted/40',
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
