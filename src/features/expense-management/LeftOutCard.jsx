import { UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/common/Button'
import { IncludePeopleModal } from './IncludePeopleModal'
import { isManager } from './expenseRules'
import { leftOutPeople } from './leftOutRules'

const DISMISS_KEY = 'eventsplit.leftOut.'

function readDismissed(eventId) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(DISMISS_KEY + eventId) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

/** Putting the card away for someone with no share doesn't hide it once they are only missing from the older expenses. */
const dismissToken = (m) => (m.noShare ? m.id : `${m.id}:some`)

/** "Mohith", "Mohith and Eben", "Mohith, Eben and 2 more". */
function nameList(people) {
  const names = people.map((m) => m.display_name)
  if (names.length <= 2) return names.join(' and ')
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]}`
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`
}

/**
 * For managers: people who share no expense, or miss the ones saved before they
 * were added, with a way to add them. It can be put away on this device and
 * returns for people added later; with `keepNoShare` (the Split page) it stays
 * as long as someone has no share at all.
 */
export function LeftOutCard({ membership, roster, expenses, keepNoShare = false }) {
  const { event } = membership
  const [dismissed, setDismissed] = useState(() => readDismissed(event.id))
  const [adding, setAdding] = useState(null) // the people the dialog opened with
  const usable = isManager(membership.role) && !['completed', 'cancelled', 'archived'].includes(event.status)
  const everyone = usable ? leftOutPeople(roster, expenses) : []
  const noShare = everyone.filter((m) => m.noShare)
  const stays = keepNoShare && noShare.length > 0
  const people = stays || everyone.some((m) => !dismissed.includes(dismissToken(m))) ? everyone : []
  const one = people.length === 1

  function dismiss() {
    const tokens = everyone.map(dismissToken)
    setDismissed(tokens)
    try {
      window.localStorage.setItem(DISMISS_KEY + event.id, JSON.stringify(tokens))
    } catch {
      // Private mode or full storage: it stays away until the page is closed.
    }
  }

  return (
    <>
      {people.length > 0 && (
        <section
          aria-label="People without expenses"
          data-print="hide"
          className="flex items-start gap-3 rounded-2xl border border-pending/40 bg-card p-4 shadow-xs"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-pending/15 text-ink">
            <UserPlus className="size-5" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold break-words text-ink">
                {nameList(people)}{' '}
                {noShare.length === people.length
                  ? `${one ? "isn't" : "aren't"} in any expense`
                  : `${one ? 'is' : 'are'} missing from some expenses`}
              </h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                Expenses are shared by the people chosen when they were saved. Add {one ? 'this person' : 'them'} to
                split the cost with everyone.
              </p>
            </div>
            <Button size="sm" className="self-start sm:self-center" onClick={() => setAdding(people)}>
              Add to expenses
            </Button>
          </div>
          {!stays && (
            <button
              type="button"
              aria-label="Dismiss"
              onClick={dismiss}
              className="-mt-2 -mr-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          )}
        </section>
      )}
      {adding && (
        <IncludePeopleModal
          membership={membership}
          people={adding}
          roster={roster}
          expenses={expenses}
          onClose={() => setAdding(null)}
        />
      )}
    </>
  )
}
