import { cn } from '@/utils/cn'

/** Label, hint and the field's validation error, next to the field (spec §22). */
export function Field({ id, label, hint, error, required, className, labelAction, children }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium text-ink">
          {label}
          {required && (
            <span className="text-pay" aria-hidden="true">
              {' '}
              *
            </span>
          )}
        </label>
        {labelAction}
      </div>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm text-pay">
          {error}
        </p>
      )}
    </div>
  )
}
