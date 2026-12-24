import { Avatar } from '@/components/common/Avatar'
import { Button } from '@/components/common/Button'
import { Checkbox } from '@/components/forms/Checkbox'
import { SearchField } from '@/components/forms/SearchField'
import { cn } from '@/utils/cn'
import { contactLine } from '../peopleRules'

/** One person to tick. Someone already there can't be ticked and says why. */
export function PersonCheckRow({ person, checked, onChange, there = false }) {
  const contact = contactLine(person)
  return (
    <li>
      <label
        className={cn(
          'flex min-h-14 items-center gap-3 rounded-xl px-3 py-2 transition-colors duration-150',
          there ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-canvas has-checked:bg-sun-yellow/15',
        )}
      >
        <Checkbox label={person.displayName} checked={checked} disabled={there} onChange={onChange} />
        <Avatar
          name={person.displayName}
          src={person.avatarUrl}
          className={cn('bg-pale-sky!', there && 'opacity-60')}
        />
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-sm font-semibold', there ? 'text-ink-muted' : 'text-ink')}>
            {person.displayName}
          </span>
          {contact && <span className="block truncate text-xs text-ink-muted">{contact}</span>}
        </span>
        {there && (
          <span className="shrink-0 rounded-full bg-canvas px-2 py-0.5 text-xs text-ink-muted">Already added</span>
        )}
      </label>
    </li>
  )
}

/**
 * Search, then the count with Select all and Clear selection. Stays at the
 * top of the dialog while the list scrolls under it.
 */
export function SelectionBar({ q, onSearch, label, placeholder, count, allSelected, canSelect, onAll, onClear }) {
  return (
    <div className="sticky -top-4 z-10 -mx-5 space-y-2 border-b border-line bg-card px-5 pt-1 pb-2">
      <SearchField value={q} onChange={onSearch} label={label} placeholder={placeholder} />
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <p aria-live="polite" className="text-sm font-semibold text-ink tabular-nums">
          {count} selected
        </p>
        <div className="-mr-2 flex">
          <Button variant="ghost" size="sm" disabled={!canSelect || allSelected} onClick={onAll}>
            Select all
          </Button>
          <Button variant="ghost" size="sm" disabled={count === 0} onClick={onClear}>
            Clear selection
          </Button>
        </div>
      </div>
    </div>
  )
}
