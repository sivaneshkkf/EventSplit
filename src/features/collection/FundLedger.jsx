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
  const label = (r) => LEDGER_LABELS[r.transaction_type] ?? r.transaction_type
  // Narrow tables: the transaction (date and description under it), a signed
  // amount and the balance; wider ones add the date, then split money in and
  // out, then give the description its own column.
  const columns = [
    {
      key: 'date',
      header: 'Date',
      hideBelow: 'md',
      className: 'whitespace-nowrap',
      render: (r) => formatDate(r.transaction_date),
    },
    {
      key: 'transaction',
      header: 'Transaction',
      render: (r) => (
        <div className="min-w-0">
          <p className="font-medium">{label(r)}</p>
          <p className="text-xs break-words text-ink-muted @4xl:hidden">
            <span className="@lg:hidden">{formatDate(r.transaction_date)} · </span>
            {r.description}
          </p>
        </div>
      ),
    },
    {
      key: 'description',
      header: 'Description',
      hideBelow: 'xl',
      render: (r) => (
        <span className="block min-w-0">
          <span className="block break-words">{r.description}</span>
          {(r.notes || r.reference_number) && (
            <span className="block text-xs break-words text-ink-muted">
              {[r.reference_number && `Ref ${r.reference_number}`, r.notes].filter(Boolean).join(' · ')}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      hideFrom: 'lg',
      render: (r) => (
        <span className={r.direction === 'in' ? 'text-receive' : 'text-ink'}>
          {r.direction === 'in' ? '+' : '−'}
          {money(r.amountPaise)}
        </span>
      ),
    },
    {
      key: 'in',
      header: 'Money in',
      align: 'right',
      hideBelow: 'lg',
      render: (r) => (r.direction === 'in' ? money(r.amountPaise) : '—'),
    },
    {
      key: 'out',
      header: 'Money out',
      align: 'right',
      hideBelow: 'lg',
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
    />
  )
}
