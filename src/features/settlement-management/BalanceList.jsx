import { Avatar } from '@/components/common/Avatar'
import { formatMoney } from '@/utils/money'
import { BalanceAmount } from './BalanceAmount'

const STATUS_NOTES = { invited: 'Not joined yet', left: 'Left', removed: 'Removed' }

/**
 * Each participant's result (mobile-first spec §12.2): contributed to the
 * event fund, paid personally, their share, and the net with an explicit
 * "Gets back" / "Owes" / "Settled" label. Refunds from the fund and confirmed
 * payments are listed when there are any (they are part of the net).
 * Approved expenses and confirmed payments only; payments waiting for
 * confirmation are shown beside the net, not in it.
 */
export function BalanceList({ balances, currency, meId, showContributed = true }) {
  const money = (paise) => formatMoney(paise, currency)
  return (
    <ul className="grid gap-3 lg:grid-cols-2" aria-label="Participant results">
      {balances.map((b) => {
        const figures = [
          showContributed && ['Contributed', b.contributedPaise],
          ['Paid personally', b.paidPaise],
          ['Share', b.sharePaise],
          b.returnedPaise > 0 && ['Refunded by fund', b.returnedPaise],
          b.sentPaise > 0 && ['Paid back', b.sentPaise],
          b.receivedPaise > 0 && ['Received back', b.receivedPaise],
        ].filter(Boolean)
        return (
          <li
            key={b.memberId}
            className={`rounded-xl border p-3 sm:p-4 ${b.memberId === meId ? 'border-brand/40 bg-brand/5' : 'border-line bg-card'}`}
          >
            <div className="flex items-center gap-3">
              <Avatar name={b.name} size="sm" />
              <p className="min-w-0 flex-1 text-sm font-medium break-words text-ink">
                {b.name}
                {b.memberId === meId && <span className="font-normal text-ink-muted"> (you)</span>}
                {STATUS_NOTES[b.status] && (
                  <span className="ml-2 text-xs font-normal text-ink-muted">{STATUS_NOTES[b.status]}</span>
                )}
              </p>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              {figures.map(([label, paise]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-xs text-ink-muted">{label}</dt>
                  <dd className="font-medium text-ink tabular-nums">{money(paise)}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
              <span className="text-xs font-medium text-ink-muted">Net</span>
              <BalanceAmount paise={b.netPaise} currency={currency} showLabel className="text-right text-sm" />
            </div>
            {b.pendingOutPaise + b.pendingInPaise > 0 && (
              <p className="mt-1 text-xs text-pending">
                {b.pendingOutPaise > 0 && `${money(b.pendingOutPaise)} marked as paid, not confirmed yet`}
                {b.pendingOutPaise > 0 && b.pendingInPaise > 0 && ' · '}
                {b.pendingInPaise > 0 && `${money(b.pendingInPaise)} to confirm`}
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}
