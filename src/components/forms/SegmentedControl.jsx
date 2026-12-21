import { useId } from 'react'
import { cn } from '@/utils/cn'

/**
 * A small set of mutually exclusive options shown side by side (native radio
 * buttons, so arrow keys work). Controlled: `value` and `onChange(value)`.
 * The options share the width equally when there's room. On a narrow screen a
 * label of several words wraps onto two lines inside its own option, and an
 * option is never narrower than its longest word, so text never spills over.
 */
export function SegmentedControl({ label, options, value, onChange, disabled = false, className }) {
  const name = useId()
  return (
    <fieldset className={cn('min-w-0', className)} disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      <div className="grid auto-cols-[minmax(min-content,1fr)] grid-flow-col gap-1 rounded-lg border border-line bg-canvas p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'flex min-h-9 min-w-0 cursor-pointer items-center justify-center rounded-md px-1.5 py-1.5 text-center text-sm leading-tight font-medium text-balance transition-colors sm:px-3',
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
