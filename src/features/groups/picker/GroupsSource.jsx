import { ChevronDown, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '@/components/feedback/EmptyState'
import { Checkbox } from '@/components/forms/Checkbox'
import { cn } from '@/utils/cn'
import { AvatarStack } from '../AvatarStack'
import { GroupIcon } from '../GroupIcon'
import { countLabel, searchGroups } from '../peopleRules'
import { PersonCheckRow, SelectionBar } from './PeopleChecklist'

/** A group to tick as a whole, with its members inside to tick one by one. */
function GroupChoice({ group, people, open, onOpen, picker }) {
  const free = people.filter((person) => !picker.isThere(person))
  const chosen = free.filter((person) => picker.isSelected(person)).length
  const all = free.length > 0 && chosen === free.length
  const listId = `group-choice-${group.id}`

  return (
    <li
      className={cn(
        'overflow-hidden rounded-2xl border bg-card transition-[border-color,box-shadow] duration-200',
        chosen ? 'border-storm-gray/50 shadow-sm' : 'border-line',
      )}
    >
      <div className="flex items-center gap-3 px-3 py-2.5">
        <Checkbox
          label={`Everyone in ${group.name}`}
          checked={all}
          indeterminate={chosen > 0 && !all}
          disabled={free.length === 0}
          onChange={() => {
            picker.toggle(free, !all)
            if (!all) onOpen(true)
          }}
        />
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => onOpen(!open)}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-pale-sky text-storm-gray">
            <GroupIcon name={group.icon} className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-ink">{group.name}</span>
            <span className="block text-xs text-ink-muted tabular-nums">
              {chosen ? `${chosen} of ${countLabel(group.members.length)}` : countLabel(group.members.length)}
            </span>
          </span>
          <AvatarStack people={group.members} max={3} className="hidden sm:flex" />
          <ChevronDown
            className={cn('size-5 shrink-0 text-ink-muted transition-transform duration-200', open && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
      </div>
      {open && (
        <ul id={listId} aria-label={`Members of ${group.name}`} className="animate-fade-in border-t border-line p-1.5">
          {people.length === 0 && <li className="px-3 py-3 text-sm text-ink-muted">Nobody in this group yet.</li>}
          {people.map((person) => (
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
    </li>
  )
}

/** "Select from groups": every group, with its members inside, plus saved members who aren't in one. */
export function GroupsSource({ directory, picker }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(() => new Set(directory.groups.length === 1 ? [directory.groups[0].id] : []))
  const loose = directory.people.filter((person) => person.groupNames.length === 0)
  const all = loose.length
    ? [...directory.groups, { id: 'none', name: 'Not in a group', icon: 'users', members: loose }]
    : directory.groups

  if (directory.people.length === 0) {
    return (
      <EmptyState
        icon={UsersRound}
        title={directory.groups.length ? 'Your groups are empty' : 'No groups yet'}
        description="Create groups on the Groups tab of All Events. Then you can add everyone in them to an event at once."
        className="border-none"
      />
    )
  }

  const groups = searchGroups(all, q)
  const searching = q.trim() !== ''
  const visible = groups.flatMap((group) => group.matching ?? group.members).filter((person) => !picker.isThere(person))

  return (
    <div className="min-h-[45dvh]">
      <SelectionBar
        q={q}
        onSearch={setQ}
        label="Search groups and members"
        placeholder="Search groups or members…"
        count={picker.count}
        canSelect={visible.length > 0}
        allSelected={visible.every((person) => picker.isSelected(person))}
        onAll={() => picker.toggle(visible, true)}
        onClear={picker.clear}
      />
      {groups.length === 0 && <p className="py-8 text-center text-sm text-ink-muted">Nothing matches “{q.trim()}”.</p>}
      <ul className="space-y-2.5 pt-3" aria-label="Groups">
        {groups.map((group) => (
          <GroupChoice
            key={group.id}
            group={group}
            people={group.matching ?? group.members}
            open={open.has(group.id) || (searching && Boolean(group.matching))}
            onOpen={(on) =>
              setOpen((now) => {
                const next = new Set(now)
                if (on) next.add(group.id)
                else next.delete(group.id)
                return next
              })
            }
            picker={picker}
          />
        ))}
      </ul>
    </div>
  )
}
