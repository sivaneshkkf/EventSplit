import { ArrowRight, HandCoins } from 'lucide-react'
import { Button } from '@/components/common/Button'
import { formatMoney } from '@/utils/money'

/**
 * Who pays whom (spec §9.1): the fewest payments that settle everyone,
 * largest debts first. `canRecord(suggestion)` decides whether the viewer
 * gets a button to record it; `onRecord(suggestion)` opens the form.
 */
export function SuggestionList({ suggestions, currency, nameOf, meId, canRecord, onRecord }) {
  const mineFirst = [...suggestions].sort(
    (a, b) =>
      Number([b.fromMemberId, b.toMemberId].includes(meId)) - Number([a.fromMemberId, a.toMemberId].includes(meId)),
  )
  return (
    <ul className="space-y-2" aria-label="Suggested payments">
      {mineFirst.map((s) => {
        const mine = s.fromMemberId === meId || s.toMemberId === meId
        const label =
          s.fromMemberId === meId
            ? `You pay ${nameOf(s.toMemberId)}`
            : s.toMemberId === meId
              ? `${nameOf(s.fromMemberId)} pays you`
              : null
        return (
          <li
            key={`${s.fromMemberId}-${s.toMemberId}`}
            className={`flex flex-wrap items-center gap-3 rounded-lg border p-3 ${mine ? 'border-brand/40 bg-brand/5' : 'border-line'}`}
          >
            <HandCoins className="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-sm text-ink">
              {label ?? (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  {nameOf(s.fromMemberId)}
                  <ArrowRight className="size-4 text-ink-muted" aria-label="pays" />
                  {nameOf(s.toMemberId)}
                </span>
              )}
            </p>
            <span className="text-sm font-semibold text-ink tabular-nums">{formatMoney(s.amountPaise, currency)}</span>
            {canRecord(s) && (
              <Button variant={mine ? 'primary' : 'secondary'} size="sm" onClick={() => onRecord(s)}>
                {s.toMemberId === meId ? 'Record received' : s.fromMemberId === meId ? 'Mark as paid' : 'Record'}
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
