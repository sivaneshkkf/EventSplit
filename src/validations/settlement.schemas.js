import { z } from 'zod'
import { isISODate, todayISO } from '@/utils/dates'
import { formatMoney, toPaise } from '@/utils/money'
import { isMoney } from './expense.schemas'

/**
 * Record a payment (spec §9.2). The amount is checked against what the payer
 * owes and the receiver is owed (`maxPaise`, from confirmed balances); the
 * database checks it again when recording and when confirming.
 */
export function settlementSchema({ maxPaise, currency = 'INR' }) {
  return z
    .object({
      fromMemberId: z.string().min(1, { error: 'Choose who paid.' }),
      toMemberId: z.string().min(1, { error: 'Choose who received it.' }),
      amount: z
        .string()
        .trim()
        .refine(isMoney, { error: 'Enter an amount like 500 or 500.50 (at most 2 decimals).' })
        .refine((value) => !isMoney(value) || toPaise(value) > 0, { error: 'The amount must be greater than zero.' }),
      method: z.enum(['cash', 'upi', 'bank_transfer', 'other'], { error: 'Choose how it was paid.' }),
      paidOn: z
        .string()
        .refine(isISODate, { error: 'Choose the date it was paid.' })
        .refine((value) => !isISODate(value) || value <= todayISO(), { error: 'The date can’t be in the future.' }),
      reference: z.string().trim().max(100, { error: 'Use 100 characters or fewer.' }),
      notes: z.string().trim().max(1000, { error: 'Use 1,000 characters or fewer.' }),
    })
    .superRefine((form, ctx) => {
      if (form.fromMemberId && form.fromMemberId === form.toMemberId) {
        ctx.addIssue({ code: 'custom', path: ['toMemberId'], message: 'Someone can’t pay themselves.' })
        return
      }
      if (!isMoney(form.amount) || !form.fromMemberId || !form.toMemberId) return
      const max = maxPaise(form.fromMemberId, form.toMemberId)
      if (max <= 0) {
        ctx.addIssue({ code: 'custom', path: ['amount'], message: 'Nothing is owed between these two right now.' })
      } else if (toPaise(form.amount) > max) {
        ctx.addIssue({
          code: 'custom',
          path: ['amount'],
          message: `That’s more than is outstanding. At most ${formatMoney(max, currency)}.`,
        })
      }
    })
}
