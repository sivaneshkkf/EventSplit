import { z } from 'zod'
import { isISODate, todayISO } from '@/utils/dates'
import { formatMoney, toPaise } from '@/utils/money'
import { isMoney } from './expense.schemas'

/**
 * Initial collection forms. Limits mirror migration 20261217180000; the
 * database checks every amount again against the stored totals.
 */

const amountField = (label = 'amount') =>
  z
    .string()
    .trim()
    .refine(isMoney, { error: `Enter an ${label} like 500 or 500.50 (at most 2 decimals).` })
    .refine((value) => !isMoney(value) || toPaise(value) > 0, { error: 'The amount must be greater than zero.' })

const dateField = z
  .string()
  .refine(isISODate, { error: 'Choose the date.' })
  .refine((value) => !isISODate(value) || value <= todayISO(), { error: 'The date can’t be in the future.' })

const capAmount = (maxPaise, currency, message) => (form, ctx) => {
  if (!isMoney(form.amount)) return
  const max = typeof maxPaise === 'function' ? maxPaise(form) : maxPaise
  if (max !== null && max !== undefined && toPaise(form.amount) > max) {
    ctx.addIssue({ code: 'custom', path: ['amount'], message: message(formatMoney(Math.max(0, max), currency)) })
  }
}

/** { enabled, collectionType, defaultAmount, deadline } → { field: message } (empty when valid). */
export function collectionSettingsErrors(value) {
  if (!value?.enabled) return {}
  const errors = {}
  if (!['fixed', 'custom'].includes(value.collectionType)) errors.collectionType = 'Choose fixed or custom.'
  if (!isMoney(value.defaultAmount)) errors.defaultAmount = 'Enter an amount like 2000 or 2000.50.'
  else if (toPaise(String(value.defaultAmount).trim()) === 0)
    errors.defaultAmount = 'The amount must be greater than zero.'
  if (value.deadline && !isISODate(value.deadline)) errors.deadline = 'Choose a valid date.'
  return errors
}

/** Record one collection payment. maxPaise(form): what the chosen member still owes. */
export function collectionPaymentSchema({ maxPaise, currency = 'INR' }) {
  return z
    .object({
      memberId: z.string().min(1, { error: 'Choose who paid.' }),
      amount: amountField(),
      method: z.enum(['cash', 'upi', 'bank_transfer', 'other'], { error: 'Choose how it was paid.' }),
      paidOn: dateField,
      reference: z.string().trim().max(100, { error: 'Use 100 characters or fewer.' }),
      notes: z.string().trim().max(1000, { error: 'Use 1,000 characters or fewer.' }),
    })
    .superRefine(capAmount(maxPaise, currency, (max) => `That’s more than they still owe (${max}).`))
}

/** Refund or carry forward. maxPaise(form): the smaller of the fund balance and what the member is owed. */
export function refundSchema({ maxPaise, currency = 'INR' }) {
  return z
    .object({
      memberId: z.string().min(1, { error: 'Choose who gets the money.' }),
      amount: amountField(),
      method: z.enum(['cash', 'upi', 'bank_transfer', 'other', 'carried_forward'], { error: 'Choose how.' }),
      paidOn: dateField,
      reference: z.string().trim().max(100, { error: 'Use 100 characters or fewer.' }),
      notes: z.string().trim().max(1000, { error: 'Use 1,000 characters or fewer.' }),
    })
    .superRefine(capAmount(maxPaise, currency, (max) => `At most ${max} right now.`))
}

/** Adjustment: money a member put into the fund (in) or took out of it (out). */
export function adjustmentSchema({ fundPaise, currency = 'INR' }) {
  return z
    .object({
      memberId: z.string().min(1, { error: 'Choose who it is for.' }),
      direction: z.enum(['in', 'out'], { error: 'Choose money in or money out.' }),
      amount: amountField(),
      reason: z
        .string()
        .trim()
        .min(3, { error: 'Say why the adjustment is needed.' })
        .max(1000, { error: 'Use 1,000 characters or fewer.' }),
      paidOn: dateField,
    })
    .superRefine(
      capAmount(
        (form) => (form.direction === 'out' ? fundPaise : null),
        currency,
        (max) => `The event fund has only ${max}.`,
      ),
    )
}

/** Expected contribution for one member: zero allowed (exempt), never below what they've paid. */
export function expectedAmountSchema({ minPaise, currency = 'INR' }) {
  return z.object({
    amount: z
      .string()
      .trim()
      .refine(isMoney, { error: 'Enter an amount like 2000 or 2000.50.' })
      .refine((value) => !isMoney(value) || toPaise(value) >= minPaise, {
        error: `They’ve already paid ${formatMoney(minPaise, currency)}, so it can’t be lower.`,
      }),
  })
}
