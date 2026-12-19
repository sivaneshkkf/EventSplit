import { zodResolver } from '@hookform/resolvers/zod'
import { Info } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { SelectField } from '@/components/forms/SelectField'
import { TextareaField } from '@/components/forms/TextareaField'
import { TextField } from '@/components/forms/TextField'
import { Modal } from '@/components/modals/Modal'
import { PAYMENT_METHODS } from '@/config/constants'
import { useRecordSettlement } from '@/hooks/useSettlements'
import { todayISO } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { formatAmount, formatMoney, paiseToDecimalString } from '@/utils/money'
import { settlementSchema } from '@/validations/settlement.schemas'
import { ProofPicker } from './ProofPicker'
import { balancesById, maxPayment, paymentParties, recordMode } from './settlementRules'

const COPY = {
  paid: { title: 'Mark a payment as paid', submit: 'Mark as paid' },
  received: { title: 'Record money you received', submit: 'Confirm received' },
  other: { title: 'Record a payment', submit: 'Record payment' },
}

/**
 * Record a payment (spec §9.2). EventSplit never moves money: people pay by
 * cash, UPI or bank first, then record it here. A payment the payer records
 * waits for the receiver to confirm; one the receiver records is confirmed.
 *
 * Mount it only while open: each mount gets a fresh idempotency key, so a
 * retried submit can't record the payment twice.
 * `initial`: { fromMemberId, toMemberId, amountPaise } (e.g. from a suggestion).
 */
export function RecordPaymentModal({ eventId, me, balances, currency = 'INR', initial = {}, onClose }) {
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const [proof, setProof] = useState(null)
  const record = useRecordSettlement(eventId)
  const byId = balancesById(balances)
  const nameOf = (id) => {
    const b = byId.get(id)
    return b ? `${b.name}${id === me.id ? ' (you)' : ''}` : 'Someone'
  }
  const parties = paymentParties(me, balances)
  const fromDefault =
    initial.fromMemberId ?? parties.fixedFrom ?? (parties.fromOptions.length === 1 ? parties.fromOptions[0] : '')
  const toDefault =
    initial.toMemberId ?? parties.fixedTo ?? (parties.toOptions.length === 1 ? parties.toOptions[0] : '')
  const startMax = maxPayment(balances, fromDefault, toDefault)
  const startAmount = initial.amountPaise ? Math.min(initial.amountPaise, startMax || initial.amountPaise) : startMax

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(settlementSchema({ maxPaise: (from, to) => maxPayment(balances, from, to), currency })),
    defaultValues: {
      fromMemberId: fromDefault,
      toMemberId: toDefault,
      amount: startAmount > 0 ? paiseToDecimalString(startAmount) : '',
      method: 'upi',
      paidOn: todayISO(),
      reference: '',
      notes: '',
    },
  })
  const [fromId, toId] = useWatch({ control, name: ['fromMemberId', 'toMemberId'] })
  const max = maxPayment(balances, fromId, toId)
  const mode = recordMode(me, fromId, toId)
  const copy = COPY[mode]
  const nothingToRecord = parties.fromOptions.length === 0 || parties.toOptions.length === 0

  const submit = handleSubmit((values) =>
    record.mutate(
      { values, idempotencyKey, proofFile: proof },
      {
        onSuccess: ({ settlement, proofError }) => {
          const amount = formatAmount(settlement.amount, currency)
          if (settlement.status === 'confirmed')
            toast.success(`${amount} from ${nameOf(settlement.from_member_id)} confirmed.`)
          else toast.success(`${amount} marked as paid. Waiting for ${nameOf(settlement.to_member_id)} to confirm.`)
          if (proofError)
            toast.error(`The payment is saved, but the proof didn’t upload: ${getErrorMessage(proofError)}`)
          onClose()
        },
        onError: (error) => toast.error(getErrorMessage(error, 'Couldn’t record the payment.')),
      },
    ),
  )

  const options = (ids) => ids.map((id) => ({ value: id, label: nameOf(id) }))

  return (
    <Modal
      open
      onClose={onClose}
      title={copy.title}
      description="EventSplit doesn’t send money. Pay by cash, UPI or bank transfer first, then record it here."
      dismissible={!record.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={record.isPending} fullWidth className="sm:w-auto">
            Cancel
          </Button>
          {!nothingToRecord && (
            <Button type="submit" form="record-payment" loading={record.isPending} fullWidth className="sm:w-auto">
              {copy.submit}
            </Button>
          )}
        </>
      }
    >
      {nothingToRecord ? (
        <p className="text-sm text-ink-muted">
          {parties.fromOptions.length === 0 && parties.toOptions.length === 0
            ? 'Everyone is settled. There’s nothing to record.'
            : 'You’re settled, so there’s no payment of yours to record. The organizer or an admin can record payments between others.'}
        </p>
      ) : (
        <form id="record-payment" onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Paid by"
              required
              placeholder="Choose who paid"
              options={options(parties.fromOptions)}
              disabled={Boolean(parties.fixedFrom)}
              error={errors.fromMemberId?.message}
              {...register('fromMemberId', {
                onChange: (e) => {
                  const next = maxPayment(balances, e.target.value, toId)
                  if (next > 0) setValue('amount', paiseToDecimalString(next))
                },
              })}
            />
            <SelectField
              label="Paid to"
              required
              placeholder="Choose who received it"
              options={options(parties.toOptions)}
              disabled={Boolean(parties.fixedTo)}
              error={errors.toMemberId?.message}
              {...register('toMemberId', {
                onChange: (e) => {
                  const next = maxPayment(balances, fromId, e.target.value)
                  if (next > 0) setValue('amount', paiseToDecimalString(next))
                },
              })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={`Amount (${currency})`}
              required
              inputMode="decimal"
              autoComplete="off"
              hint={max > 0 ? `Up to ${formatMoney(max, currency)}. A part payment is fine.` : undefined}
              error={errors.amount?.message}
              {...register('amount')}
            />
            <TextField
              label="Paid on"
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
              label="Reference"
              placeholder="UPI or bank reference"
              maxLength={100}
              autoComplete="off"
              error={errors.reference?.message}
              {...register('reference')}
            />
          </div>
          <TextareaField label="Notes" rows={2} maxLength={1000} error={errors.notes?.message} {...register('notes')} />
          {mode !== 'received' && <ProofPicker file={proof} onChange={setProof} disabled={record.isPending} />}
          <p className="flex gap-2 text-xs text-ink-muted">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {mode === 'received'
              ? 'You’re the one receiving it, so it counts as confirmed straight away.'
              : `Balances change once ${nameOf(toId) === 'Someone' ? 'the receiver' : nameOf(toId)} confirms receiving it.`}
          </p>
        </form>
      )}
    </Modal>
  )
}
