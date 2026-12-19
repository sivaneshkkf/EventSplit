import { useId } from 'react'
import { cn } from '@/utils/cn'

/**
 * An on/off setting: a native checkbox styled as a switch, with a label and
 * a description. Works with React Hook Form: spread `register('name')` into it.
 */
export function SwitchField({ label, description, className, ref, ...props }) {
  const id = useId()
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-sm font-medium text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-sm text-ink-muted">{description}</span>}
      </label>
      <span className="relative inline-flex shrink-0 items-center">
        <input
          id={id}
          ref={ref}
          type="checkbox"
          role="switch"
          className="peer absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          {...props}
        />
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none flex h-7 w-12 items-center rounded-full bg-line p-0.5 transition-colors',
            'peer-checked:bg-brand-strong peer-focus-visible:ring-2 peer-focus-visible:ring-brand peer-focus-visible:ring-offset-2',
            'peer-disabled:opacity-60 peer-checked:[&>span]:translate-x-5',
          )}
        >
          <span className="size-6 rounded-full bg-white shadow-sm transition-transform" />
        </span>
      </span>
    </div>
  )
}
