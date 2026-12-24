import { Avatar } from '@/components/common/Avatar'
import { DataTable } from '@/components/tables/DataTable'
import { formatMoney } from '@/utils/money'
import { BalanceAmount } from './BalanceAmount'

const STATUS_NOTES = { invited: 'Not joined yet', left: 'Left', removed: 'Removed' }

/** Nothing contributed, paid, shared or settled: "Settled" would suggest they had something to settle. */
const untouched = (b) =>
  ['netPaise', 'contributedPaise', 'paidPaise', 'sharePaise', 'returnedPaise', 'sentPaise', 'receivedPaise'].every(
    (key) => !b[key],
  )

/**
 * Each participant's result (mobile-first spec §12.2) as a table:
 * contributed to the event fund, paid personally, their share, and the net
 * with an explicit "Gets back" / "Owes" / "Settled" label. Refunds from the
 * fund and confirmed payments get columns when anyone has them (they are
 * part of the net). Phones show the name with the share under it, and the
 * net; wider screens add the rest. Someone in no approved expense, with nothing
 * paid, reads "No share". Approved expenses and confirmed payments only;
 * payments waiting for confirmation are noted under the name, not counted.
 */
export function BalanceList({ balances, currency, meId, showContributed = true }) {
  const money = (paise) => formatMoney(paise, currency)
  const any = (key) => balances.some((b) => b[key] > 0)
  const amount = (key, header, hideBelow) => ({
    key,
    header,
    align: 'right',
    hideBelow,
    render: (b) => money(b[key]),
  })

  const columns = [
    {
      key: 'name',
      header: 'Participant',
      render: (b) => (
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden shrink-0 @sm:block">
            <Avatar name={b.name} size="sm" />
          </span>
          <div className="min-w-0">
            <p className="font-medium break-words">
              {b.name}
              {b.memberId === meId && <span className="font-normal text-ink-muted"> (you)</span>}
            </p>
            <p className="text-xs text-ink-muted @sm:hidden">
              Share <span className="font-semibold text-ink tabular-nums">{money(b.sharePaise)}</span>
            </p>
            {STATUS_NOTES[b.status] && <p className="text-xs text-ink-muted">{STATUS_NOTES[b.status]}</p>}
            {b.pendingOutPaise + b.pendingInPaise > 0 && (
              <p className="text-xs text-pending">
                {b.pendingOutPaise > 0 && `${money(b.pendingOutPaise)} marked as paid, not confirmed yet`}
                {b.pendingOutPaise > 0 && b.pendingInPaise > 0 && ' · '}
                {b.pendingInPaise > 0 && `${money(b.pendingInPaise)} to confirm`}
              </p>
            )}
          </div>
        </div>
      ),
    },
    showContributed && amount('contributedPaise', 'Contributed', 'md'),
    amount('paidPaise', 'Paid personally', 'md'),
    amount('sharePaise', 'Share', 'sm'),
    any('returnedPaise') && amount('returnedPaise', 'Refunded by fund', 'lg'),
    any('sentPaise') && amount('sentPaise', 'Paid back', 'lg'),
    any('receivedPaise') && amount('receivedPaise', 'Received back', 'lg'),
    {
      key: 'net',
      header: 'Net',
      align: 'right',
      render: (b) =>
        untouched(b) ? (
          <span className="text-ink-muted">No share</span>
        ) : (
          <BalanceAmount paise={b.netPaise} currency={currency} showLabel stacked />
        ),
    },
  ].filter(Boolean)

  return (
    <DataTable
      caption="Participant results"
      columns={columns}
      rows={balances}
      rowKey={(b) => b.memberId}
      empty={null}
      rowClassName={(b) => (b.memberId === meId ? 'bg-brand/5' : undefined)}
    />
  )
}
