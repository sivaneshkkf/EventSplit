import { useState } from 'react'
import { matchesPerson } from '../peopleRules'
import { PersonCheckRow, SelectionBar } from './PeopleChecklist'

/** A flat, searchable list of people to tick (saved members, or an event's participants). */
export function PeopleSource({ people, picker, label, placeholder }) {
  const [q, setQ] = useState('')
  const shown = people.filter((person) => matchesPerson(person, q))
  const free = shown.filter((person) => !picker.isThere(person))

  return (
    <div className="min-h-[45dvh]">
      <SelectionBar
        q={q}
        onSearch={setQ}
        label={`Search ${label.toLowerCase()}`}
        placeholder={placeholder}
        count={picker.count}
        canSelect={free.length > 0}
        allSelected={free.every((person) => picker.isSelected(person))}
        onAll={() => picker.toggle(free, true)}
        onClear={picker.clear}
      />
      {shown.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink-muted">Nobody matches “{q.trim()}”.</p>
      ) : (
        <ul className="-mx-3 space-y-0.5 pt-2" aria-label={label}>
          {shown.map((person) => (
            <PersonCheckRow
              key={person.id}
              person={person}
              there={picker.isThere(person)}
              checked={picker.isSelected(person)}
              onChange={(on) => picker.toggle([person], on)}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
