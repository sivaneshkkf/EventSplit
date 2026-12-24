import { Check, Minus } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { cn } from '@/utils/cn'

/** A checkbox in the app's colours: storm gray with a yellow tick, or a dash when only some are chosen. */
export function Checkbox({ label, checked, indeterminate = false, onChange, disabled, className }) {
  const ref = useRef(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate
  }, [indeterminate])
  const Icon = indeterminate ? Minus : Check

  return (
    <span className={cn('relative inline-flex size-6 shrink-0', className)}>
      <input
        ref={ref}
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="peer size-full cursor-pointer appearance-none rounded-lg border-2 border-line-strong bg-card transition-colors duration-150 checked:border-storm-gray checked:bg-storm-gray indeterminate:border-storm-gray indeterminate:bg-storm-gray disabled:cursor-not-allowed disabled:opacity-60"
      />
      <Icon
        strokeWidth={3.5}
        aria-hidden="true"
        className="pointer-events-none absolute inset-1 size-4 scale-50 text-sun-yellow opacity-0 transition-[transform,opacity] duration-150 ease-out-soft peer-checked:scale-100 peer-checked:opacity-100 peer-indeterminate:scale-100 peer-indeterminate:opacity-100"
      />
    </span>
  )
}
