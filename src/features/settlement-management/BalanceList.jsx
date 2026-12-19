import { Avatar } from '@/components/common/Avatar'
import { formatMoney } from '@/utils/money'
import { BalanceAmount } from './BalanceAmount'

const STATUS_NOTES = { invited: 'Not joined yet', left: 'Left', removed: 'Removed' }

/**
 * Everyone's balance (spec §8): contributed to the event fund, refunded from
 * it, paid personally, share, settled and what's left.
 * Counts approved expenses and confirmed payments only; payments waiting for
 * confirmation are shown beside the balance, not in it.
 */
export function BalanceList({ balances, currency, meId }) {
  const money = (paise) => formatMoney(paise, currency)
  return (
    <ul className="divide-y divide-line" aria-label="Balances">
      {balances.map((b) => {
        const pending = b.pendingOutPaise + b.pendingInPaise
        return (
          <li key={b.memberId} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
            <Avatar name={b.name} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium break-words text-ink">
                {b.name}
                {b.memberId === meId && <span className="font-normal text-ink-muted"> (you)</span>}
                {STATUS_NOTES[b.status] && (
                  <span className="ml-2 text-xs font-normal text-ink-muted">{STATUS_NOTES[b.status]}</span>
                )}
              </p>
              <dl className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-muted">
                {b.contributedPaise > 0 && (
                  <div className="flex gap-1">
                    <dt>Contributed</dt>
                    <dd className="tabular-nums">{money(b.contributedPaise)}</dd>
                  </div>
                )}
                {b.returnedPaise > 0 && (
                  <div className="flex gap-1">
                    <dt>Refunded</dt>
                    <dd className="tabular-nums">{money(b.returnedPaise)}</dd>
                  </div>
                )}
                <div className="flex gap-1">
                  <dt>Paid</dt>
                  <dd className="tabular-nums">{money(b.paidPaise)}</dd>
                </div>
                <div className="flex gap-1">
                  <dt>Share</dt>
                  <dd className="tabular-nums">{money(b.sharePaise)}</dd>
                </div>
                {b.sentPaise > 0 && (
                  <div className="flex gap-1">
                    <dt>Paid back</dt>
                    <dd className="tabular-nums">{money(b.sentPaise)}</dd>
                  </div>
                )}
                {b.receivedPaise > 0 && (
                  <div className="flex gap-1">
                    <dt>Received</dt>
                    <dd className="tabular-nums">{money(b.receivedPaise)}</dd>
                  </div>
                )}
              </dl>
              {pending > 0 && (
                <p className="mt-0.5 text-xs text-pending">
                  {b.pendingOutPaise > 0 && `${money(b.pendingOutPaise)} marked as paid, not confirmed yet`}
                  {b.pendingOutPaise > 0 && b.pendingInPaise > 0 && ' · '}
                  {b.pendingInPaise > 0 && `${money(b.pendingInPaise)} to confirm`}
                </p>
              )}
            </div>
            <BalanceAmount paise={b.netPaise} currency={currency} showLabel className="shrink-0 text-right text-sm" />
          </li>
        )
      })}
    </ul>
  )
}
