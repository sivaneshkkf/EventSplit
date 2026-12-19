import { DataTable } from '@/components/tables/DataTable'
import { formatDate } from '@/utils/dates'
import { formatMoney } from '@/utils/money'
import { LEDGER_LABELS } from './collectionRules'

/**
 * The event fund's transaction history (INITIAL_COLLECTION_SPEC §8): every
 * collection, expense, refund, adjustment and reversal with money in, money
 * out and the running balance, in the order they were recorded. Built from
 * the persisted ledger; nothing is computed here but formatting.
 */
export function FundLedger({ ledger, currency = 'INR' }) {
  const money = (p) => formatMoney(p, currency)
  const columns = [
    { key: 'date', header: 'Date', render: (r) => formatDate(r.transaction_date) },
    { key: 'type', header: 'Transaction', render: (r) => LEDGER_LABELS[r.transaction_type] ?? r.transaction_type },
    {
      key: 'description',
      header: 'Description',
      render: (r) => (
        <span className="block min-w-0">
          <span className="block truncate">{r.description}</span>
          {(r.notes || r.reference_number) && (
            <span className="block truncate text-xs text-ink-muted">
              {[r.reference_number && `Ref ${r.reference_number}`, r.notes].filter(Boolean).join(' · ')}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'in',
      header: 'Money in',
      align: 'right',
      render: (r) => (r.direction === 'in' ? money(r.amountPaise) : '—'),
    },
    {
      key: 'out',
      header: 'Money out',
      align: 'right',
      render: (r) => (r.direction === 'out' ? money(r.amountPaise) : '—'),
    },
    { key: 'balance', header: 'Balance', align: 'right', render: (r) => money(r.balancePaise) },
  ]
  return (
    <DataTable
      caption="Fund transactions"
      columns={columns}
      rows={ledger.data}
      loading={ledger.isPending}
      error={ledger.error}
      onRetry={() => ledger.refetch()}
      empty={{
        title: 'No fund transactions yet',
        description: 'Collections, fund expenses and refunds will appear here.',
      }}
      renderMobileCard={(r) => (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-line bg-card p-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">{r.description}</p>
            <p className="text-xs text-ink-muted">
              {formatDate(r.transaction_date)} · {LEDGER_LABELS[r.transaction_type] ?? r.transaction_type}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className={`text-sm font-semibold tabular-nums ${r.direction === 'in' ? 'text-receive' : 'text-ink'}`}>
              {r.direction === 'in' ? '+' : '−'}
              {money(r.amountPaise)}
            </p>
            <p className="text-xs text-ink-muted tabular-nums">Balance {money(r.balancePaise)}</p>
          </div>
        </div>
      )}
    />
  )
}
