import { Checkbox } from '@/components/forms/Checkbox'

/** One line to tick in the dialogs that change several saved expenses at once. */
export function ExpensePickRow({ checked, onChange, disabled, label, title, children }) {
  return (
    <li>
      <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-canvas">
        <Checkbox label={label} checked={checked} onChange={onChange} disabled={disabled} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium break-words text-ink">{title}</span>
          {children}
        </span>
      </label>
    </li>
  )
}
