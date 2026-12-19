import { useId } from 'react'
import { cn } from '@/utils/cn'

/**
 * A small set of mutually exclusive options shown side by side (native radio
 * buttons, so arrow keys work). Controlled: `value` and `onChange(value)`.
 */
export function SegmentedControl({ label, options, value, onChange, disabled = false, className }) {
  const name = useId()
  return (
    <fieldset className={cn('min-w-0', className)} disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg border border-line bg-canvas p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'flex min-h-9 min-w-0 cursor-pointer items-center justify-center rounded-md px-1.5 sm:px-3 text-center text-sm font-medium whitespace-nowrap transition-colors',
              'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand',
              value === option.value ? 'bg-card text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
