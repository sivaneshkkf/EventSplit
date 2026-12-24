import { zodResolver } from '@hookform/resolvers/zod'
import { Info } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { SelectField } from '@/components/forms/SelectField'
import { TextareaField } from '@/components/forms/TextareaField'
import { TextField } from '@/components/forms/TextField'
import { Modal } from '@/components/modals/Modal'
import { PAYMENT_METHODS, REFUND_METHODS } from '@/config/constants'
import { ProofPicker } from '@/features/settlement-management/ProofPicker'
import {
  useRecordAdjustment,
  useRecordCollectionPayment,
  useRecordRefund,
  useReversePayment,
  useUpdateContribution,
} from '@/hooks/useCollection'
import { formatDate, todayISO } from '@/utils/dates'
import { paiseAtRate, rateText } from '@/utils/childRates'
import { getErrorMessage } from '@/utils/errors'
import { formatMoney, paiseToDecimalString, toPaise } from '@/utils/money'
import {
  adjustmentSchema,
  collectionPaymentSchema,
  expectedAmountSchema,
  refundSchema,
} from '@/validations/collection.schemas'
import { remainingPaise } from './collectionRules'

const footerButtons = ({ onClose, pending, form, label, tone = 'primary' }) => (
  <>
    <Button variant="secondary" onClick={onClose} disabled={pending} fullWidth className="sm:w-auto">
      Cancel
    </Button>
    <Button type="submit" form={form} variant={tone} loading={pending} fullWidth className="sm:w-auto">
      {label}
    </Button>
  </>
)

function Facts({ rows }) {
  return (
    <dl className="grid grid-cols-3 gap-2 rounded-lg bg-canvas p-3 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-ink-muted">{label}</dt>
          <dd className="font-semibold text-ink tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * Record one payment received (INITIAL_COLLECTION_SPEC §6). Mount only while
 * open: each mount gets a fresh idempotency key, so a double submit or a retry
 * records it once. Offline it is saved as a draft and the toast says so.
 */
export function RecordCollectionModal({ eventId, members, currency = 'INR', initialMemberId = '', onClose }) {
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const [receipt, setReceipt] = useState(null)
  const record = useRecordCollectionPayment(eventId)
  const owing = members.filter((m) => remainingPaise(m) > 0)
  const byId = new Map(members.map((m) => [m.memberId, m]))
  const start = byId.get(initialMemberId) ?? (owing.length === 1 ? owing[0] : null)

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(
      collectionPaymentSchema({
        maxPaise: (form) => (byId.get(form.memberId) ? remainingPaise(byId.get(form.memberId)) : null),
        currency,
      }),
    ),
    defaultValues: {
      memberId: start?.memberId ?? '',
      amount: start ? paiseToDecimalString(remainingPaise(start)) : '',
      method: 'cash',
      paidOn: todayISO(),
      reference: '',
      notes: '',
    },
  })
  const memberId = useWatch({ control, name: 'memberId' })
  const member = byId.get(memberId)
  const money = (p) => formatMoney(p, currency)

  const submit = handleSubmit((values) =>
    record.mutate(
      { values, idempotencyKey, receiptFile: receipt },
      {
        onSuccess: (result) => {
          if (result.queued) {
            toast.info(
              `You’re offline. ${money(toPaise(values.amount))} from ${member?.name} is saved and will sync when you’re back online.`,
            )
          } else {
            toast.success(`${money(toPaise(values.amount))} received from ${member?.name}.`)
            if (result.receiptError)
              toast.error(
                `The payment is saved, but the receipt didn’t upload: ${getErrorMessage(result.receiptError)}`,
              )
          }
          onClose()
        },
        onError: (error) => toast.error(getErrorMessage(error, 'Couldn’t record the payment.')),
      },
    ),
  )

  return (
    <Modal
      open
      onClose={onClose}
      title="Record a contribution"
      description="Money a participant handed over for the event fund."
      dismissible={!record.isPending}
      footer={
        owing.length
          ? footerButtons({ onClose, pending: record.isPending, form: 'record-collection', label: 'Record payment' })
          : null
      }
    >
      {owing.length === 0 ? (
        <p className="text-sm text-ink-muted">Everyone has paid in full. There’s nothing left to collect.</p>
      ) : (
        <form id="record-collection" onSubmit={submit} noValidate className="space-y-4">
          <SelectField
            label="Participant"
            required
            placeholder="Choose who paid"
            options={owing.map((m) => ({ value: m.memberId, label: m.name }))}
            error={errors.memberId?.message}
            {...register('memberId', {
              onChange: (e) => {
                const next = byId.get(e.target.value)
                if (next) setValue('amount', paiseToDecimalString(remainingPaise(next)))
              },
            })}
          />
          {member && (
            <Facts
              rows={[
                ['Expected', money(member.expectedPaise)],
                ['Already received', money(member.receivedPaise)],
                ['Remaining', money(remainingPaise(member))],
              ]}
            />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={`Amount received now (${currency})`}
              required
              inputMode="decimal"
              autoComplete="off"
              hint="A part payment is fine."
              error={errors.amount?.message}
              {...register('amount')}
            />
            <TextField
              label="Payment date"
              type="date"
              required
              max={todayISO()}
              error={errors.paidOn?.message}
              {...register('paidOn')}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Method"
              required
              options={PAYMENT_METHODS}
              error={errors.method?.message}
              {...register('method')}
            />
            <TextField
              label="Transaction reference"
              placeholder="Optional"
              maxLength={100}
              autoComplete="off"
              error={errors.reference?.message}
              {...register('reference')}
            />
          </div>
          <TextareaField label="Notes" rows={2} maxLength={1000} error={errors.notes?.message} {...register('notes')} />
          <ProofPicker label="Receipt" file={receipt} onChange={setReceipt} disabled={record.isPending} />
        </form>
      )}
    </Modal>
  )
}

/**
 * Refund (or carry forward) money from the fund to a member who is owed it
 * (INITIAL_COLLECTION_SPEC §11, §12). balances: from get_event_balances.
 * initial: { memberId, amountPaise } from a refund recommendation.
 */
export function RefundModal({ eventId, balances, fundPaise, currency = 'INR', initial = {}, onClose }) {
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const refund = useRecordRefund(eventId)
  const owed = (balances ?? []).filter((b) => b.netPaise > 0)
  const byId = new Map(owed.map((b) => [b.memberId, b]))
  const maxFor = (id) => (byId.get(id) ? Math.min(fundPaise, byId.get(id).netPaise) : null)
  const startId = initial.memberId ?? (owed.length === 1 ? owed[0].memberId : '')
  const startMax = maxFor(startId) ?? 0
  const startAmount = initial.amountPaise ? Math.min(initial.amountPaise, startMax) : startMax

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(refundSchema({ maxPaise: (form) => maxFor(form.memberId), currency })),
    defaultValues: {
      memberId: startId,
      amount: startAmount > 0 ? paiseToDecimalString(startAmount) : '',
      method: 'cash',
      paidOn: todayISO(),
      reference: '',
      notes: '',
    },
  })
  const [memberId, method] = useWatch({ control, name: ['memberId', 'method'] })
  const max = maxFor(memberId)
  const money = (p) => formatMoney(p, currency)
  const nameOf = (id) => byId.get(id)?.name ?? 'Someone'

  const submit = handleSubmit((values) =>
    refund.mutate(
      { values, idempotencyKey },
      {
        onSuccess: () => {
          toast.success(
            values.method === 'carried_forward'
              ? `${money(toPaise(values.amount))} carried forward for ${nameOf(values.memberId)}.`
              : `${money(toPaise(values.amount))} refunded to ${nameOf(values.memberId)}.`,
          )
          onClose()
        },
        onError: (error) => toast.error(getErrorMessage(error, 'Couldn’t record the refund.')),
      },
    ),
  )

  const nothing = owed.length === 0 || fundPaise <= 0
  return (
    <Modal
      open
      onClose={onClose}
      title="Refund from the event fund"
      description="Return unused money to someone who is owed it, or carry it forward to a later event. Pay them first, then record it here."
      dismissible={!refund.isPending}
      footer={
        nothing
          ? null
          : footerButtons({
              onClose,
              pending: refund.isPending,
              form: 'record-refund',
              label: method === 'carried_forward' ? 'Carry forward' : 'Record refund',
            })
      }
    >
      {nothing ? (
        <p className="text-sm text-ink-muted">
          {fundPaise <= 0 ? 'The event fund is empty.' : 'Nobody is owed money right now.'}
        </p>
      ) : (
        <form id="record-refund" onSubmit={submit} noValidate className="space-y-4">
          <SelectField
            label="Refund to"
            required
            placeholder="Choose who gets it"
            options={owed.map((b) => ({ value: b.memberId, label: `${b.name} (owed ${money(b.netPaise)})` }))}
            error={errors.memberId?.message}
            {...register('memberId', {
              onChange: (e) => {
                const next = maxFor(e.target.value)
                if (next > 0) setValue('amount', paiseToDecimalString(next))
              },
            })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={`Amount (${currency})`}
              required
              inputMode="decimal"
              autoComplete="off"
              hint={max ? `Up to ${money(max)} (the fund holds ${money(fundPaise)}).` : undefined}
              error={errors.amount?.message}
              {...register('amount')}
            />
            <TextField
              label="Date"
              type="date"
              required
              max={todayISO()}
              error={errors.paidOn?.message}
              {...register('paidOn')}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="How"
              required
              options={REFUND_METHODS}
              error={errors.method?.message}
              {...register('method')}
            />
            <TextField
              label="Reference"
              placeholder="Optional"
              maxLength={100}
              autoComplete="off"
              error={errors.reference?.message}
              {...register('reference')}
            />
          </div>
          <TextareaField label="Notes" rows={2} maxLength={1000} error={errors.notes?.message} {...register('notes')} />
          {method === 'carried_forward' && (
            <p className="flex gap-2 text-xs text-ink-muted">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              The money leaves this event’s fund and is recorded as held for them for a future event.
            </p>
          )}
        </form>
      )}
    </Modal>
  )
}

/** A documented correction for one member: money they put in outside the collection, or took out. Organizer only. */
export function AdjustmentModal({ eventId, members, fundPaise, currency = 'INR', onClose }) {
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const adjust = useRecordAdjustment(eventId)
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(adjustmentSchema({ fundPaise, currency })),
    defaultValues: { memberId: '', direction: 'in', amount: '', reason: '', paidOn: todayISO() },
  })
  const direction = useWatch({ control, name: 'direction' })
  const submit = handleSubmit((values) =>
    adjust.mutate(
      { values, idempotencyKey },
      {
        onSuccess: () => {
          toast.success('Adjustment recorded.')
          onClose()
        },
        onError: (error) => toast.error(getErrorMessage(error, 'Couldn’t record the adjustment.')),
      },
    ),
  )
  return (
    <Modal
      open
      onClose={onClose}
      title="Record a fund adjustment"
      description="For money that moved outside the collection, for example someone topping up the fund or taking cash out. Both change that person’s balance. A reason is required and kept."
      dismissible={!adjust.isPending}
      footer={footerButtons({
        onClose,
        pending: adjust.isPending,
        form: 'fund-adjustment',
        label: 'Record adjustment',
      })}
    >
      <form id="fund-adjustment" onSubmit={submit} noValidate className="space-y-4">
        <SegmentedControl
          label="Direction"
          value={direction}
          onChange={(next) => setValue('direction', next, { shouldValidate: Boolean(errors.amount) })}
          options={[
            { value: 'in', label: 'Money in' },
            { value: 'out', label: 'Money out' },
          ]}
        />
        <SelectField
          label="Person"
          required
          placeholder="Choose who"
          options={members.map((m) => ({ value: m.memberId, label: m.name }))}
          error={errors.memberId?.message}
          {...register('memberId')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={`Amount (${currency})`}
            required
            inputMode="decimal"
            autoComplete="off"
            hint={direction === 'out' ? `The fund holds ${formatMoney(fundPaise, currency)}.` : undefined}
            error={errors.amount?.message}
            {...register('amount')}
          />
          <TextField
            label="Date"
            type="date"
            required
            max={todayISO()}
            error={errors.paidOn?.message}
            {...register('paidOn')}
          />
        </div>
        <TextareaField
          label="Reason"
          required
          rows={2}
          maxLength={1000}
          error={errors.reason?.message}
          {...register('reason')}
        />
      </form>
    </Modal>
  )
}

/**
 * Change one member's expected contribution (0 = not required), or put them
 * back on the default. `rate`: what they pay of it in percent (a child's rate).
 */
export function ExpectedAmountModal({ member, defaultPaise, rate = 100, currency = 'INR', onClose }) {
  const update = useUpdateContribution()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(expectedAmountSchema({ minPaise: member.receivedPaise, currency })),
    defaultValues: { amount: paiseToDecimalString(member.expectedPaise) },
  })
  const save = (expectedAmount) =>
    update.mutate(
      { memberId: member.memberId, expectedAmount },
      {
        onSuccess: () => {
          toast.success(`${member.name}’s contribution updated.`)
          onClose()
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )
  const submit = handleSubmit((values) => save(values.amount))
  return (
    <Modal
      open
      onClose={onClose}
      title={`Expected from ${member.name}`}
      description={`${
        rate === 100
          ? `The default is ${formatMoney(defaultPaise, currency)}`
          : `As a child (${rateText(rate)}) they pay ${formatMoney(paiseAtRate(defaultPaise, rate), currency)}`
      }. Use 0 if they don’t need to contribute.`}
      size="sm"
      dismissible={!update.isPending}
      footer={
        <>
          {member.isCustom && (
            <Button
              variant="ghost"
              onClick={() => save(null)}
              disabled={update.isPending}
              fullWidth
              className="sm:mr-auto sm:w-auto"
            >
              {rate === 100 ? 'Use the default' : 'Use the child’s rate'}
            </Button>
          )}
          {footerButtons({ onClose, pending: update.isPending, form: 'expected-amount', label: 'Save' })}
        </>
      }
    >
      <form id="expected-amount" onSubmit={submit} noValidate>
        <TextField
          label={`Expected contribution (${currency})`}
          required
          inputMode="decimal"
          autoComplete="off"
          hint={member.receivedPaise ? `Already received ${formatMoney(member.receivedPaise, currency)}.` : undefined}
          error={errors.amount?.message}
          {...register('amount')}
        />
      </form>
    </Modal>
  )
}

/** Reverse a payment entered by mistake: the original stays in the history, marked reversed. Reason required. */
export function ReversePaymentModal({ payment, memberName, currency = 'INR', onClose }) {
  const reverse = useReversePayment()
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)
  function confirm() {
    const text = reason.trim()
    if (text.length < 3) return setError('Say why, for example “entered twice”.')
    setError(null)
    reverse.mutate(
      { paymentId: payment.id, reason: text },
      {
        onSuccess: () => {
          toast.success('Payment reversed.')
          onClose()
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    )
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Reverse this payment?"
      description={`${formatMoney(payment.amountPaise, currency)} from ${memberName} on ${formatDate(payment.payment_date)}. It stays in the history as reversed and comes out of the event fund.`}
      size="sm"
      dismissible={!reverse.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={reverse.isPending} fullWidth className="sm:w-auto">
            Keep it
          </Button>
          <Button variant="danger" onClick={confirm} loading={reverse.isPending} fullWidth className="sm:w-auto">
            Reverse payment
          </Button>
        </>
      }
    >
      <TextareaField
        label="Reason"
        required
        rows={3}
        maxLength={500}
        placeholder="Entered twice"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        error={error}
      />
    </Modal>
  )
}
