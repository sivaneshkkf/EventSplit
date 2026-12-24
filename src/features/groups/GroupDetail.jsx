import { ArrowLeft, EllipsisVertical, PenLine, Trash2, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/common/Button'
import { Menu } from '@/components/common/Menu'
import { EmptyState } from '@/components/feedback/EmptyState'
import { SearchField } from '@/components/forms/SearchField'
import { GroupCover } from './GroupCard'
import { GroupIcon } from './GroupIcon'
import { MemberCard } from './MemberCard'
import { countLabel, matchesPerson } from './peopleRules'

/**
 * One group and its members, or (without `group`) everyone you've saved.
 * onGroup(action, group) and onMember(action, person) run the menus' actions.
 */
export function GroupDetail({ group, people, onBack, onGroup, onMember }) {
  const [q, setQ] = useState('')
  const shown = people.filter((person) => matchesPerson(person, q))

  return (
    <section aria-labelledby="group-heading" className="space-y-4">
      <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={onBack} className="-ml-3">
        All groups
      </Button>

      <div className="relative flex flex-wrap items-end justify-between gap-4 rounded-3xl p-4 text-white shadow-md sm:p-5">
        <div className="absolute inset-0 overflow-hidden rounded-3xl bg-storm-gray" aria-hidden="true">
          <GroupCover group={group ?? { id: 'everyone' }} className="size-full" />
          <div className="absolute inset-0 bg-linear-to-r from-storm-gray-deep/90 via-storm-gray-deep/70 to-storm-gray-deep/40" />
        </div>
        <div className="relative flex min-w-0 flex-1 basis-60 items-center gap-4 pt-8 @[34rem]:pt-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-sun-yellow text-storm-gray shadow-md">
            <GroupIcon name={group?.icon ?? 'users'} className="size-7" />
          </span>
          <div className="min-w-0">
            <h2 id="group-heading" className="text-2xl leading-tight font-extrabold tracking-tight break-words">
              {group?.name ?? 'All members'}
            </h2>
            <p className="mt-0.5 text-sm text-pale-sky">
              <span className="tabular-nums">{countLabel(people.length)}</span>
              {group?.description
                ? ` · ${group.description}`
                : group
                  ? ''
                  : ' · everyone you’ve saved, in any group or none'}
            </p>
          </div>
        </div>
        {group && (
          <div data-surface="dark" className="relative flex items-center gap-2">
            <Button icon={UserPlus} onClick={() => onGroup('add', group)}>
              Add members
            </Button>
            <Menu
              triggerLabel={`More options for ${group.name}`}
              triggerClassName="size-11 justify-center bg-white/15 px-0! text-white ring-1 ring-white/25 hover:bg-white/25!"
              trigger={<EllipsisVertical className="size-5" aria-hidden="true" />}
              items={[
                { key: 'edit', label: 'Rename or edit', icon: PenLine, onSelect: () => onGroup('edit', group) },
                {
                  key: 'delete',
                  label: 'Delete group',
                  icon: Trash2,
                  tone: 'danger',
                  onSelect: () => onGroup('delete', group),
                },
              ]}
            />
          </div>
        )}
      </div>

      {people.length > 4 && (
        <SearchField
          value={q}
          onChange={setQ}
          label="Search members"
          placeholder="Search by name, mobile or email…"
          className="[&_input]:rounded-xl [&_input]:shadow-xs"
        />
      )}
      {people.length === 0 ? (
        <EmptyState
          icon={Users}
          title={group ? 'Nobody in this group yet' : 'No saved members yet'}
          description={
            group
              ? 'Add people by hand, choose saved members, or copy them from one of your events.'
              : 'People you add to a group are saved here.'
          }
          action={
            group && (
              <Button icon={UserPlus} onClick={() => onGroup('add', group)}>
                Add members
              </Button>
            )
          }
        />
      ) : shown.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink-muted">Nobody matches “{q.trim()}”.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 @[34rem]:grid-cols-2 @[56rem]:grid-cols-3" aria-label="Members">
          {shown.map((person, index) => (
            <MemberCard key={person.id} person={person} inGroup={Boolean(group)} index={index} onAction={onMember} />
          ))}
        </ul>
      )}
    </section>
  )
}
