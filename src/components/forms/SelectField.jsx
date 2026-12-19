import { ChevronDown } from 'lucide-react'
import { useId } from 'react'
import { Field } from './Field'
import { controlClasses, fieldAria } from './fieldStyles'

/**
 * Native select: used for form dropdowns and list filters ("filter
 * dropdown" in the design system). Native controls give the best mobile UX.
 */
export function SelectField({ label, hint, error, required, options, placeholder, className, ref, ...props }) {
  const id = useId()
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} className={className}>
      <div className="relative">
        <select
          id={id}
          ref={ref}
          required={required}
          className={controlClasses(Boolean(error), 'appearance-none pr-10')}
          {...fieldAria(id, { error, hint })}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        />
      </div>
    </Field>
  )
}
