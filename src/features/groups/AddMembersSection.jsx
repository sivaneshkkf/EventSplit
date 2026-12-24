import { CalendarDays, UserPlus, Users, UsersRound, X } from 'lucide-react'
import { Avatar } from '@/components/common/Avatar'
import { Button } from '@/components/common/Button'
import { ChildToggle } from '@/components/forms/ChildToggle'
import { contactLine, countLabel } from './peopleRules'

const WAYS = [
  { source: 'manual', label: 'Add manually', hint: 'Type their details', icon: UserPlus },
  { source: 'groups', label: 'Select from Groups', hint: 'Friends, family, office…', icon: UsersRound },
  { source: 'event', label: 'Copy from Existing Event', hint: 'The same people again', icon: CalendarDays },
]

/**
 * "Add members" on the Create Event form: three ways to add people, and who
 * is in so far. `onAdd(source)` opens the picker (outside this form, because
 * it has forms of its own). Everyone is added together with the event.
 * `onChild(person, isChild)` marks someone as a child.
 */
export function AddMembersSection({ people, onAdd, onRemove, onChild, onClear, disabled }) {
  return (
    <section aria-labelledby="add-members" className="@container border-t border-line pt-5">
      <div className="mb-3 flex min-h-9 flex-wrap items-center justify-between gap-x-3">
        <h2 id="add-members" className="flex items-center gap-2 text-base font-bold tracking-tight text-ink">
          <Users className="size-5 shrink-0 text-storm-gray" aria-hidden="true" />
          Add members
        </h2>
        <p className="text-sm text-ink-muted tabular-nums" aria-live="polite">
          {people.length ? `You + ${countLabel(people.length)}` : 'Optional'}
        </p>
      </div>

      <div className="grid gap-2.5 @[34rem]:grid-cols-3">
        {WAYS.map(({ source, label, hint, icon: Icon }) => (
          <button
            key={source}
            type="button"
            disabled={disabled}
            onClick={() => onAdd(source)}
            className="group flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-card p-3 text-left shadow-xs transition-[border-color,box-shadow,transform] duration-200 hover:border-line-strong hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 @[34rem]:flex-col @[34rem]:items-start"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-pale-sky text-storm-gray transition-colors duration-200 group-hover:bg-sun-yellow">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink">{label}</span>
              <span className="block text-xs text-ink-muted">{hint}</span>
            </span>
          </button>
        ))}
      </div>

      {people.length > 0 && (
        <div className="mt-4">
          <ul className="grid gap-2 @[34rem]:grid-cols-2" aria-label="Members to add">
            {people.map((person) => (
              <li
                key={person.id}
                className="@container min-w-0 animate-fade-in rounded-xl border border-line bg-card py-1.5 pr-1 pl-3"
              >
                <div className="flex flex-wrap items-center gap-x-3">
                  <Avatar name={person.displayName} src={person.avatarUrl} className="bg-pale-sky!" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{person.displayName}</span>
                    {contactLine(person) && (
                      <span className="block truncate text-xs text-ink-muted">{contactLine(person)}</span>
                    )}
                  </span>
                  <ChildToggle
                    name={person.displayName}
                    checked={person.isChild}
                    disabled={disabled}
                    onChange={(on) => onChild(person, on)}
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${person.displayName}`}
                    disabled={disabled}
                    onClick={() => onRemove(person)}
                    className="flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-1 flex justify-end">
            <Button variant="ghost" size="sm" disabled={disabled} onClick={onClear}>
              Remove all
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
