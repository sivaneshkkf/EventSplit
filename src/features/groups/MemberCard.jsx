import { EllipsisVertical, Mail, PenLine, Phone, StickyNote, Trash2, UserMinus } from 'lucide-react'
import { Avatar } from '@/components/common/Avatar'
import { Menu } from '@/components/common/Menu'

/** A saved member. In a group the menu removes them from it; among all members it deletes them. */
export function MemberCard({ person, inGroup, index = 0, onAction }) {
  return (
    <li
      style={{ animationDelay: `${Math.min(index, 11) * 40}ms` }}
      className="relative flex min-w-0 animate-card-in items-start gap-3 rounded-2xl border border-line bg-card p-4 shadow-xs transition-shadow duration-200 hover:shadow-md has-[[role=menu]]:z-10"
    >
      <Avatar name={person.displayName} src={person.avatarUrl} size="lg" className="bg-pale-sky!" />
      <div className="min-w-0 flex-1 pt-0.5">
        <h3 className="text-base font-bold break-words text-ink">{person.displayName}</h3>
        <ul className="mt-1 space-y-1 text-sm text-ink-muted [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0">
          {person.phone && (
            <li className="flex gap-2">
              <Phone aria-hidden="true" />
              <a href={`tel:${person.phone.replace(/[^\d+]/g, '')}`} className="hover:text-ink hover:underline">
                {person.phone}
              </a>
            </li>
          )}
          {person.email && (
            <li className="flex min-w-0 gap-2">
              <Mail aria-hidden="true" />
              <a href={`mailto:${person.email}`} className="min-w-0 break-all hover:text-ink hover:underline">
                {person.email}
              </a>
            </li>
          )}
          {person.notes && (
            <li className="flex min-w-0 gap-2">
              <StickyNote aria-hidden="true" />
              <span className="line-clamp-3 min-w-0 break-words">{person.notes}</span>
            </li>
          )}
          {!person.phone && !person.email && !person.notes && <li>No contact details</li>}
        </ul>
        {!inGroup && person.groupNames.length > 0 && (
          <p className="mt-2.5 flex flex-wrap gap-1.5">
            <span className="sr-only">In </span>
            {person.groupNames.map((name) => (
              <span
                key={name}
                className="max-w-full truncate rounded-full bg-pale-sky/70 px-2.5 py-0.5 text-xs font-medium text-ink"
              >
                {name}
              </span>
            ))}
          </p>
        )}
      </div>
      <Menu
        className="-mt-2 -mr-2"
        triggerLabel={`More options for ${person.displayName}`}
        triggerClassName="size-11 justify-center px-0! text-ink-muted hover:text-ink"
        trigger={<EllipsisVertical className="size-5" aria-hidden="true" />}
        items={[
          { key: 'edit', label: 'Edit member', icon: PenLine, onSelect: () => onAction('edit', person) },
          inGroup
            ? {
                key: 'remove',
                label: 'Remove from group',
                icon: UserMinus,
                tone: 'danger',
                onSelect: () => onAction('remove', person),
              }
            : {
                key: 'delete',
                label: 'Delete member',
                icon: Trash2,
                tone: 'danger',
                onSelect: () => onAction('delete', person),
              },
        ]}
      />
    </li>
  )
}
