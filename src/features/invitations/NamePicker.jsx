import { Check } from 'lucide-react'
import { useId, useState } from 'react'
import { SearchField } from '@/components/forms/SearchField'
import { cn } from '@/utils/cn'

/** Long lists get a search box. */
const SEARCH_FROM = 9

/** One name out of the people already in the event. */
export function NamePicker({ people, value, onChange, disabled = false }) {
  const [query, setQuery] = useState('')
  const name = useId()
  const wanted = query.trim().toLowerCase()
  const shown = wanted ? people.filter((p) => p.name.toLowerCase().includes(wanted)) : people

  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="mb-2 text-sm font-medium text-ink">Which one is you?</legend>
      {people.length >= SEARCH_FROM && (
        <SearchField
          value={query}
          onChange={setQuery}
          label="Search names"
          placeholder="Search your name…"
          className="mb-2"
        />
      )}
      <div className="max-h-72 divide-y divide-line overflow-y-auto overscroll-contain rounded-xl border border-line">
        {shown.map((person) => {
          const chosen = person.id === value
          return (
            <label
              key={person.id}
              className={cn(
                'relative flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2 text-sm text-ink transition-colors duration-150 has-focus-visible:ring-2 has-focus-visible:ring-brand has-focus-visible:ring-inset',
                chosen ? 'bg-brand/10 font-semibold' : 'hover:bg-canvas',
              )}
            >
              <input
                type="radio"
                name={name}
                value={person.id}
                checked={chosen}
                onChange={() => onChange(person.id)}
                className="sr-only"
              />
              <span
                className={cn(
                  'flex size-5 shrink-0 items-center justify-center rounded-full border-2',
                  chosen ? 'border-storm-gray bg-storm-gray text-sun-yellow' : 'border-line-strong bg-card',
                )}
                aria-hidden="true"
              >
                {chosen && <Check className="size-3" strokeWidth={4} />}
              </span>
              <span className="min-w-0 break-words">{person.name}</span>
            </label>
          )
        })}
        {shown.length === 0 && <p className="px-4 py-3 text-sm text-ink-muted">No name matches “{query.trim()}”.</p>}
      </div>
    </fieldset>
  )
}
