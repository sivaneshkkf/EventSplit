import { useId } from 'react'
import { Field } from './Field'
import { controlClasses, fieldAria } from './fieldStyles'

export function TextareaField({ label, hint, error, required, className, rows = 4, ref, ...props }) {
  const id = useId()
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} className={className}>
      <textarea
        id={id}
        ref={ref}
        rows={rows}
        required={required}
        className={controlClasses(Boolean(error), 'py-2.5')}
        {...fieldAria(id, { error, hint })}
        {...props}
      />
    </Field>
  )
}
