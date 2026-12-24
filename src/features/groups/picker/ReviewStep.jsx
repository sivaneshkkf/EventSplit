import { useState } from 'react'
import { TriangleAlert, UserMinus, X } from 'lucide-react'
import { Avatar } from '@/components/common/Avatar'
import { Button } from '@/components/common/Button'
import { ChildToggle } from '@/components/forms/ChildToggle'
import { TextField } from '@/components/forms/TextField'
import { contactLine, skippedText } from '../peopleRules'

const withContact = (person) => [person.displayName, contactLine(person)].filter(Boolean).join(' · ')

/** What the user settles when a match isn't certain. */
function Issue({ person, onEdit, onRemove }) {
  const { issue } = person
  if (issue?.kind === 'saved') {
    return (
      <div className="space-y-2.5">
        <p>
          You already saved {issue.others.length > 1 ? 'people' : 'someone'} called {person.displayName}. Is it the same
          person?
        </p>
        <div className="flex flex-wrap gap-2">
          {issue.others.slice(0, 3).map((other) => (
            <Button
              key={other.profileId}
              variant="secondary"
              size="sm"
              className="h-auto! min-h-9 max-w-full py-1.5 text-left break-words"
              onClick={() => onEdit({ profileId: other.profileId, avatarUrl: other.avatarUrl })}
            >
              {contactLine(other) ? `Same: ${withContact(other)}` : 'Yes, the same person'}
            </Button>
          ))}
          <Button variant="secondary" size="sm" onClick={() => onEdit({ isNew: true })}>
            Someone else
          </Button>
        </div>
      </div>
    )
  }
  if (issue?.kind === 'clash') {
    return (
      <p>
        The email belongs to {issue.others[0].displayName} and the mobile number to {issue.others[1].displayName}. Leave
        them out, or go back and correct the details.
      </p>
    )
  }
  const other = issue?.other
  return (
    <div className="space-y-2.5">
      <p>
        {other?.isSelf
          ? `You're called ${person.displayName} too.`
          : other
            ? `There's already a ${withContact(other)}.`
            : issue?.kind === 'blank'
              ? 'They need a name.'
              : 'Thanks, this name is free.'}{' '}
        {issue?.kind === 'name' && 'If this is someone else, add a surname or nickname to tell them apart.'}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <TextField
          label="Name in this event"
          value={person.displayName}
          maxLength={80}
          onChange={(event) => onEdit({ displayName: event.target.value })}
          className="min-w-0 flex-1"
        />
        {issue?.kind === 'name' && (
          <Button variant="secondary" icon={UserMinus} onClick={onRemove}>
            Same person, leave out
          </Button>
        )}
      </div>
    </div>
  )
}

/**
 * The people about to be added: remove anyone, settle the possible
 * duplicates, and see who was left out because they're surely already there.
 * With `withChildren` (events) each can be marked as a child.
 */
export function ReviewStep({ review, edits, withChildren = false, onEdit, onRemove }) {
  const { people, skipped, unresolved } = review
  // Who needs a decision comes first, and keeps that place once it's settled.
  const [first] = useState(() => new Set(people.filter((person) => person.issue).map((person) => person.id)))
  const ordered = [...people].sort((a, b) => first.has(b.id) - first.has(a.id))
  return (
    <div className="space-y-4">
      {unresolved > 0 && (
        <p role="status" className="flex gap-2 text-sm font-semibold text-pending">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {unresolved === 1 ? '1 possible duplicate to check.' : `${unresolved} possible duplicates to check.`}
        </p>
      )}
      {people.length === 0 && (
        <p className="py-6 text-center text-sm text-ink-muted">Nobody left to add. Go back to choose others.</p>
      )}
      <ul className="space-y-2" aria-label="Members to add">
        {ordered.map((person) => {
          const contact = contactLine(person)
          const renamed = edits[person.id]?.displayName !== undefined
          return (
            <li key={person.id} className="@container rounded-2xl border border-line bg-card p-3">
              <div className="flex flex-wrap items-center gap-x-3">
                <Avatar name={person.displayName} src={person.avatarUrl} className="bg-pale-sky!" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{person.displayName || 'No name'}</p>
                  <p className="truncate text-xs text-ink-muted">
                    {[contact, person.source && `from ${person.source}`].filter(Boolean).join(' · ') ||
                      'No contact details'}
                  </p>
                </div>
                {withChildren && (
                  <ChildToggle
                    name={person.displayName}
                    checked={person.isChild}
                    onChange={(isChild) => onEdit(person.id, { isChild })}
                  />
                )}
                <button
                  type="button"
                  aria-label={`Leave out ${person.displayName}`}
                  onClick={() => onRemove(person)}
                  className="flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink"
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </div>
              {(person.issue || renamed) && (
                <div className="mt-3 rounded-xl border border-sun-yellow bg-sun-yellow/10 p-3 text-sm text-ink">
                  <Issue
                    person={person}
                    onEdit={(patch) => onEdit(person.id, patch)}
                    onRemove={() => onRemove(person)}
                  />
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {skipped.length > 0 && (
        <section aria-labelledby="picker-skipped" className="rounded-2xl bg-canvas p-3">
          <h3 id="picker-skipped" className="text-sm font-semibold text-ink">
            Left out as duplicates ({skipped.length})
          </h3>
          <ul className="mt-1.5 space-y-1 text-sm text-ink-muted">
            {skipped.map((item) => (
              <li key={item.person.id}>
                <span className="font-medium text-ink">{item.person.displayName}</span>: {skippedText(item)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
