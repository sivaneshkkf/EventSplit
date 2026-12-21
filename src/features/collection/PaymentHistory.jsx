import { FileText, History, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/common/Badge'
import { Button } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { FilterBar } from '@/components/forms/FilterBar'
import { SearchField } from '@/components/forms/SearchField'
import { SelectField } from '@/components/forms/SelectField'
import { SwitchField } from '@/components/forms/SwitchField'
import { TextField } from '@/components/forms/TextField'
import { CellActions, DataTable } from '@/components/tables/DataTable'
import { PAYMENT_METHODS } from '@/config/constants'
import { PAYMENT_METHOD_LABELS } from '@/features/settlement-management/settlementRules'
import { useCollectionPayments } from '@/hooks/useCollection'
import { getCollectionReceiptUrl } from '@/services/collection.service'
import { formatDate } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { countActiveFilters } from '@/utils/filters'
import { formatMoney } from '@/utils/money'
import { filterPaymentHistory, PAYMENT_HISTORY_DEFAULTS, receivedTotalPaise } from './collectionRules'

const methodLabel = (p) => PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method

/** The reversal, as "Reversed by Name: “reason”". */
const reversalNote = (p) => `Reversed by ${p.reversed_by_name}: “${p.reversal_reason}”`

function paymentColumns({ currency, canReverse, onReverse, onReceipt, opening }) {
  const money = (p) => formatMoney(p.amountPaise, currency)
  return [
    {
      key: 'date',
      header: 'Date',
      hideBelow: 'md',
      className: 'whitespace-nowrap',
      render: (p) => formatDate(p.payment_date),
    },
    {
      key: 'participant',
      header: 'Participant',
      render: (p) => (
        <div className="min-w-0">
          <p className="font-medium break-words">{p.member_name}</p>
          <p className="text-xs text-ink-muted @lg:hidden">
            <span className="@lg:hidden">{formatDate(p.payment_date)} · </span>
            {methodLabel(p)}
          </p>
          {p.status === 'reversed' && (
            <p className="text-xs break-words text-ink-muted @2xl:hidden">{reversalNote(p)}</p>
          )}
        </div>
      ),
    },
    { key: 'method', header: 'Method', hideBelow: 'md', render: methodLabel },
    {
      key: 'details',
      header: 'Details',
      hideBelow: 'lg',
      render: (p) => {
        const lines = [
          p.reference_number && `Ref ${p.reference_number}`,
          p.notes,
          p.status === 'reversed' && reversalNote(p),
        ].filter(Boolean)
        return lines.length ? (
          <div className="max-w-xs min-w-0 text-xs text-ink-muted">
            {lines.map((line) => (
              <p key={line} className="break-words">
                {line}
              </p>
            ))}
          </div>
        ) : (
          '—'
        )
      },
    },
    { key: 'recordedBy', header: 'Recorded by', hideBelow: 'lg', render: (p) => p.recorded_by_name },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (p) =>
        p.status === 'reversed' ? (
          <div className="flex flex-col items-end gap-1">
            <span className="text-ink-muted line-through" aria-label={`Reversed: ${money(p)}`}>
              {money(p)}
            </span>
            <Badge tone="pay">Reversed</Badge>
          </div>
        ) : (
          <span className="font-semibold">{money(p)}</span>
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      className: 'w-px',
      render: (p) => (
        <CellActions>
          {p.receipt_path && (
            <Button
              variant="ghost"
              size="sm"
              icon={FileText}
              loading={opening === p.receipt_path}
              onClick={() => onReceipt(p.receipt_path)}
              className="px-2.5 @lg:px-3"
            >
              <span className="sr-only @lg:not-sr-only">Receipt</span>
            </Button>
          )}
          {canReverse && p.status !== 'reversed' && (
            <Button variant="ghost" size="sm" icon={Undo2} onClick={() => onReverse(p)} className="px-2.5 @lg:px-3">
              <span className="sr-only @lg:not-sr-only">Reverse</span>
            </Button>
          )}
        </CellActions>
      ),
    },
  ]
}

/**
 * Collection payment history (mobile-first spec §8): every payment as its
 * own row (date, participant, amount, method, reference, notes, recorded
 * by), searchable by participant, with date, method and reversed payments
 * behind the Filters button.
 * Corrections are reversals: the original stays, marked reversed, and no
 * longer counts. Managers see everyone's payments; others see their own.
 */
export function PaymentHistory({ eventId, currency, canReverse, onReverse }) {
  const payments = useCollectionPayments(eventId)
  const [filters, setFilters] = useState(PAYMENT_HISTORY_DEFAULTS)
  const [opening, setOpening] = useState(null)
  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value }))
  const visible = filterPaymentHistory(payments.data, filters)
  const activeCount = countActiveFilters(filters, PAYMENT_HISTORY_DEFAULTS)

  async function openReceipt(path) {
    setOpening(path)
    try {
      window.open(await getCollectionReceiptUrl(path), '_blank', 'noopener')
    } catch (error) {
      toast.error(getErrorMessage(error, 'Couldn’t open the receipt.'))
    } finally {
      setOpening(null)
    }
  }

  return (
    <Card>
      <CardHeader
        icon={History}
        title="Payment history"
        description="Every payment is kept. A mistake is corrected by reversing it, never by deleting it."
      />
      {payments.isPending ? (
        <SkeletonBlock lines={4} label="Loading payment history" />
      ) : payments.isError ? (
        <ErrorMessage
          title="Couldn't load the payment history"
          error={payments.error}
          onRetry={() => payments.refetch()}
          retrying={payments.isFetching}
        />
      ) : payments.data.length === 0 ? (
        <p className="text-sm text-ink-muted">No collection payments recorded yet.</p>
      ) : (
        <div className="space-y-4">
          <FilterBar
            search={
              <SearchField
                label="Search by participant"
                placeholder="Participant name"
                value={filters.query}
                onChange={set('query')}
              />
            }
            activeCount={activeCount}
            onClear={() => setFilters((f) => ({ ...PAYMENT_HISTORY_DEFAULTS, query: f.query }))}
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <SelectField
                label="Method"
                placeholder="Any method"
                options={PAYMENT_METHODS}
                value={filters.method}
                onChange={(e) => set('method')(e.target.value)}
              />
              <TextField label="From" type="date" value={filters.from} onChange={(e) => set('from')(e.target.value)} />
              <TextField label="To" type="date" value={filters.to} onChange={(e) => set('to')(e.target.value)} />
            </div>
            <SwitchField
              label="Show reversed payments"
              checked={filters.showReversed}
              onChange={(e) => set('showReversed')(e.target.checked)}
            />
          </FilterBar>
          <p className="text-sm text-ink-muted" aria-live="polite">
            {visible.length} {visible.length === 1 ? 'payment' : 'payments'} ·{' '}
            <span className="font-medium text-ink tabular-nums">
              {formatMoney(receivedTotalPaise(visible), currency)}
            </span>{' '}
            received
          </p>
          {visible.length ? (
            <DataTable
              caption="Collection payments"
              columns={paymentColumns({ currency, canReverse, onReverse, onReceipt: openReceipt, opening })}
              rows={visible}
              empty={null}
            />
          ) : (
            <p className="text-sm text-ink-muted">No payments match these filters.</p>
          )}
        </div>
      )}
    </Card>
  )
}
