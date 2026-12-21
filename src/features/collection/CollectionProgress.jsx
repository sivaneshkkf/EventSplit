import { Card } from '@/components/common/Card'
import { ProgressBar } from '@/components/common/ProgressBar'

function count(n, word) {
  return `${n} ${word}`
}

/**
 * How far the initial collection has got: the percentage, a bar, the amount
 * collected of what's expected and how many people have paid, part paid or
 * not paid yet. `summary` is collectionSummary(); `money` formats paise.
 */
export function CollectionProgress({ summary, money, className }) {
  return (
    <Card className={className} aria-labelledby="collection-progress-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="collection-progress-heading" className="text-sm font-semibold text-ink">
          Collection progress
        </h2>
        <p className="text-lg font-bold tracking-tight text-ink tabular-nums">{summary.percent}%</p>
      </div>
      <ProgressBar value={summary.percent} label="Collection progress" className="mt-2" />
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-ink-muted">
        <p className="tabular-nums">{`${money(summary.receivedPaise)} of ${money(summary.expectedPaise)} collected`}</p>
        <p>
          {[
            count(summary.paidCount, 'paid'),
            count(summary.partialCount, 'part paid'),
            count(summary.unpaidCount, 'not paid'),
          ].join(' · ')}
        </p>
      </div>
    </Card>
  )
}
