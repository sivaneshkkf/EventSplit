import { CircleAlert, CircleCheck } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { controlClasses } from '@/components/forms/fieldStyles'
import { SelectField } from '@/components/forms/SelectField'
import { TextField } from '@/components/forms/TextField'
import { Modal } from '@/components/modals/Modal'
import { PAYMENT_METHODS } from '@/config/constants'
import { useBulkCollection } from '@/hooks/useCollection'
import { todayISO } from '@/utils/dates'
import { getErrorMessage, isNetworkError } from '@/utils/errors'
import { formatMoney, paiseToDecimalString } from '@/utils/money'
import { bulkItems, remainingPaise } from './collectionRules'

/**
 * Quick collection entry (INITIAL_COLLECTION_SPEC §7): amounts for many
 * people at once, one method and date. Each line keeps its own idempotency
 * key for as long as the dialog is open, so pressing Save again after a
 * partial failure (or a dropped connection) never records a line twice; the
 * server reports those as already recorded. Needs a connection.
 */
export function QuickEntryModal({ eventId, members, currency = 'INR', onClose }) {
  const bulk = useBulkCollection(eventId)
  const owing = members.filter((m) => remainingPaise(m) > 0)
  const byId = new Map(members.map((m) => [m.memberId, m]))
  const [rows, setRows] = useState(() =>
    owing.map((m) => ({ memberId: m.memberId, amount: '', reference: '', key: crypto.randomUUID() })),
  )
  const [method, setMethod] = useState('cash')
  const [paidOn, setPaidOn] = useState(todayISO())
  const [results, setResults] = useState({})
  const { items, errors, totalPaise, count } = bulkItems(rows, byId)
  const money = (p) => formatMoney(p, currency)

  const setRow = (memberId, patch) =>
    setRows((list) => list.map((r) => (r.memberId === memberId ? { ...r, ...patch } : r)))
  const fillAll = () =>
    setRows((list) => list.map((r) => ({ ...r, amount: paiseToDecimalString(remainingPaise(byId.get(r.memberId))) })))

  function save() {
    if (!count || Object.keys(errors).length) return
    if (!paidOn || paidOn > todayISO()) return toast.error('Choose a payment date that isn’t in the future.')
    bulk.mutate(
      { items: items.map((i) => ({ ...i, idempotencyKey: i.key })), method, paidOn },
      {
        onSuccess: (result) => {
          const byMember = Object.fromEntries(result.results.map((r) => [r.memberId, r]))
          setResults(byMember)
          const failed = result.results.filter((r) => r.status === 'failed')
          if (failed.length === 0) {
            toast.success(
              `${result.recordedCount} ${result.recordedCount === 1 ? 'payment' : 'payments'} recorded (${money(result.recordedPaise)}).`,
            )
            onClose()
          } else {
            toast.error(
              `${failed.length} of ${result.results.length} lines weren’t recorded. Fix them and save again; the others are saved.`,
            )
            // Recorded lines are done: clear them so they aren't sent again.
            setRows((list) =>
              list.map((r) =>
                byMember[r.memberId] && byMember[r.memberId].status !== 'failed' ? { ...r, amount: '' } : r,
              ),
            )
          }
        },
        onError: (error) =>
          toast.error(
            isNetworkError(error)
              ? 'You’re offline. Quick entry needs a connection; nothing was recorded twice. Try again when you’re back online.'
              : getErrorMessage(error, 'Couldn’t record the payments.'),
          ),
      },
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Quick collection entry"
      description="Enter what each person handed over now. Leave a line empty to skip it."
      size="lg"
      dismissible={!bulk.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={bulk.isPending} fullWidth className="sm:w-auto">
            Close
          </Button>
          <Button
            onClick={save}
            loading={bulk.isPending}
            disabled={!count || Object.keys(errors).length > 0}
            fullWidth
            className="sm:w-auto"
          >
            {count
              ? `Record ${count} ${count === 1 ? 'payment' : 'payments'} · ${money(totalPaise)}`
              : 'Record payments'}
          </Button>
        </>
      }
    >
      {owing.length === 0 ? (
        <p className="text-sm text-ink-muted">Everyone has paid in full.</p>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Method"
              options={PAYMENT_METHODS}
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            />
            <TextField
              label="Payment date"
              type="date"
              max={todayISO()}
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
            />
          </div>
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={fillAll}>
              Fill in everything still owed
            </Button>
          </div>
          <ul className="divide-y divide-line rounded-lg border border-line" aria-label="Amounts received now">
            {rows.map((row) => {
              const m = byId.get(row.memberId)
              const result = results[row.memberId]
              const error = errors[row.memberId] ?? (result?.status === 'failed' ? result.message : null)
              return (
                <li key={row.memberId} className="grid gap-2 px-3 py-3 sm:grid-cols-[1fr_8rem_9rem] sm:items-start">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{m.name}</p>
                    <p className="text-xs text-ink-muted tabular-nums">
                      Expected {money(m.expectedPaise)} · paid {money(m.receivedPaise)} · left{' '}
                      {money(remainingPaise(m))}
                    </p>
                    {result && result.status !== 'failed' && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-ink">
                        <CircleCheck className="size-3.5 text-receive" aria-hidden="true" />
                        {result.status === 'duplicate' ? 'Already recorded' : 'Recorded'}
                      </p>
                    )}
                    {error && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-pay" role="alert">
                        <CircleAlert className="size-3.5" aria-hidden="true" />
                        {error}
                      </p>
                    )}
                  </div>
                  <input
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    aria-label={`Receive now from ${m.name}`}
                    aria-invalid={error ? true : undefined}
                    className={controlClasses(Boolean(error), 'text-right')}
                    value={row.amount}
                    onChange={(e) => setRow(row.memberId, { amount: e.target.value })}
                  />
                  <input
                    autoComplete="off"
                    maxLength={100}
                    placeholder="Reference"
                    aria-label={`Reference for ${m.name}`}
                    className={controlClasses(false)}
                    value={row.reference}
                    onChange={(e) => setRow(row.memberId, { reference: e.target.value })}
                  />
                </li>
              )
            })}
          </ul>
          <p className="text-sm text-ink" aria-live="polite">
            {count} {count === 1 ? 'person' : 'people'} paying ·{' '}
            <strong className="tabular-nums">{money(totalPaise)}</strong>
          </p>
        </div>
      )}
    </Modal>
  )
}
