import { Baby, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/common/Button'
import { useDismissed } from '@/hooks/useDismissed'
import { ChildSharesModal } from './ChildSharesModal'
import { childShareOptions, keepToken, peopleInOptions } from './childShareRules'
import { isManager } from './expenseRules'

const names = (people) => {
  const all = people.map((m) => m.display_name)
  return all.length <= 2 ? all.join(' and ') : `${all[0]}, ${all[1]} and ${all.length - 2} more`
}

/**
 * For managers: saved expenses that don't follow the children's rates. A card
 * offers to review them; right after a rate was changed (`changed`, see
 * childShareOptions) the question opens by itself, then `onReviewed` is
 * called. "Keep as they are" is remembered on this device until the child's
 * rate changes again.
 */
export function ChildShares({ membership, roster, expenses, changed = null, onReviewed, card = true }) {
  const { event } = membership
  const [kept, setKept] = useDismissed(`eventsplit.childShares.${event.id}`)
  const [reviewing, setReviewing] = useState(false)
  const usable =
    isManager(membership.role) && !['completed', 'cancelled', 'archived'].includes(event.status) && roster && expenses
  const { options, others } = usable
    ? childShareOptions(membership, roster, expenses, changed)
    : { options: [], others: 0 }
  const people = peopleInOptions(options)
  const asking = options.length > 0 && (reviewing || Boolean(changed))
  const waiting = Boolean(changed && roster && expenses && !options.length)

  // Nothing saved is affected by the change: there is no question to ask, now or later.
  useEffect(() => {
    if (waiting) onReviewed?.()
  }, [waiting, onReviewed])

  const keep = () => setKept([...new Set([...kept, ...people.map(keepToken)])])

  return (
    <>
      {card && !asking && !changed && people.some((m) => !kept.includes(keepToken(m))) && (
        <section
          aria-label="Children’s shares"
          data-print="hide"
          className="flex items-start gap-3 rounded-2xl border border-pending/40 bg-card p-4 shadow-xs"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-pending/15 text-ink">
            <Baby className="size-5" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-ink">
                {options.length === 1
                  ? '1 saved expense doesn’t use the children’s rates'
                  : `${options.length} saved expenses don’t use the children’s rates`}
              </h2>
              <p className="mt-0.5 text-sm break-words text-ink-muted">
                It’s about {names(people)}. See the new shares first; nothing changes until you say so.
              </p>
            </div>
            <Button size="sm" className="self-start sm:self-center" onClick={() => setReviewing(true)}>
              Review shares
            </Button>
          </div>
          <button
            type="button"
            aria-label="Keep these shares as they are"
            onClick={keep}
            className="-mt-2 -mr-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </section>
      )}
      {asking && (
        <ChildSharesModal
          membership={membership}
          roster={roster}
          options={options}
          others={others}
          onKeep={keep}
          onClose={() => {
            setReviewing(false)
            onReviewed?.()
          }}
        />
      )}
    </>
  )
}
