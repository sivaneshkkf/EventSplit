import { useId } from 'react'
import { cn } from '@/utils/cn'
import { Field } from './Field'
import { controlClasses, fieldAria } from './fieldStyles'

/**
 * Text input wired for React Hook Form: spread `register('name')` into it.
 * (React 19 passes `ref` through as a normal prop.)
 */
export function TextField({
  label,
  hint,
  error,
  required,
  className,
  inputClassName,
  labelAction,
  endAdornment,
  type = 'text',
  ref,
  ...props
}) {
  const id = useId()
  return (
    <Field
      id={id}
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={className}
      labelAction={labelAction}
    >
      <div className="relative">
        <input
          id={id}
          ref={ref}
          type={type}
          required={required}
          className={controlClasses(Boolean(error), cn(endAdornment && 'pr-12', inputClassName))}
          {...fieldAria(id, { error, hint })}
          {...props}
        />
        {endAdornment && <div className="absolute inset-y-0 right-0 flex items-center pr-1">{endAdornment}</div>}
      </div>
    </Field>
  )
}
