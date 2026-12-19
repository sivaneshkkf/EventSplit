import { z } from 'zod'
import { FUND_PAYER_ID } from '@/config/constants'
import { isISODate } from '@/utils/dates'
import { MoneyError, splitBy, toPaise, validateExpense } from '@/utils/money'

/**
 * The add/edit expense form (spec §6.1, §7). Field limits mirror the
 * database; the money checks run the same engine the server mirrors, so the
 * form catches a mismatch before submit. The server checks everything again.
 *
 * Form shape:
 *   title, amount, categoryId, expenseDate, description, notes
 *   payerMode: 'fund' | 'single' | 'multiple'  ('fund': the event fund paid all of it)
 *   payerId                            (single payer)
 *   payerRows:  [{ memberId, amount }] (multiple payers; '' = didn't pay)
 *   splitType:  'equal' | 'custom' | 'percentage' | 'weighted'
 *   shareRows:  [{ memberId, name, selected, amount, percent, weight }]
 */

const MONEY_FORMAT = /^\d+(\.\d{1,2})?$/
const PERCENT_FORMAT = /^\d{1,3}(\.\d{1,2})?$/
const WEIGHT_FORMAT = /^\d{1,6}(\.\d{1,3})?$/
/** The database's own ceiling for one expense (private.money_value). */
export const MAX_EXPENSE_PAISE = 1_000_000_000_000

export const isMoney = (value) => MONEY_FORMAT.test(String(value ?? '').trim())

function paiseOrNull(value) {
  if (!isMoney(value)) return null
  try {
    return toPaise(String(value).trim())
  } catch {
    return null
  }
}

/** Form values → the payload the service sends ({ payments, splits } in engine shape). */
export function toExpenseValues(form) {
  const payments =
    form.payerMode === 'fund'
      ? [{ memberId: FUND_PAYER_ID, amount: String(form.amount).trim() }]
      : form.payerMode === 'multiple'
        ? form.payerRows
            .filter((row) => String(row.amount ?? '').trim() !== '')
            .map((row) => ({ memberId: row.memberId, amount: String(row.amount).trim() }))
        : form.payerId
          ? [{ memberId: form.payerId, amount: String(form.amount).trim() }]
          : []
  const splits = form.shareRows
    .filter((row) => row.selected)
    .map((row) => ({
      memberId: row.memberId,
      amount: String(row.amount ?? '').trim(),
      percent: String(row.percent ?? '').trim(),
      weight: String(row.weight ?? '').trim(),
    }))
  return {
    title: form.title.trim(),
    amount: String(form.amount).trim(),
    categoryId: form.categoryId,
    expenseDate: form.expenseDate,
    description: form.description ?? '',
    notes: form.notes ?? '',
    splitType: form.splitType,
    payments,
    splits,
  }
}

/** Friendly words for the engine's error codes. */
const SPLIT_MESSAGES = {
  NO_PARTICIPANTS: 'Select at least one person to share this expense.',
  NO_PAYERS: 'Choose who paid.',
  INVALID_UNITS: 'Every share must be greater than zero.',
  INVALID_NUMBER: 'Fill in a valid number for everyone selected.',
  TOO_MANY_DECIMALS: null, // the engine's own message names the value
  NON_POSITIVE_TOTAL: 'Enter the amount first.',
}

function splitMessage(error) {
  if (!(error instanceof MoneyError)) return 'Check the split.'
  return SPLIT_MESSAGES[error.code] ?? error.message
}

/**
 * Live preview of each person's share: { shares: { [memberId]: paise }, error }.
 * Used by the form and by the schema, so both say the same thing.
 */
export function previewSplit(form) {
  const totalPaise = paiseOrNull(form.amount)
  if (!totalPaise) return { shares: {}, error: SPLIT_MESSAGES.NON_POSITIVE_TOTAL }
  const { splits, splitType } = toExpenseValues(form)
  const empty = {
    custom: ['amount', 'Enter an amount for each person.'],
    percentage: ['percent', 'Enter a percentage for each person.'],
    weighted: ['weight', 'Enter a weight for each person.'],
  }[splitType]
  if (empty && splits.some((row) => row[empty[0]] === '')) return { shares: {}, error: empty[1] }
  try {
    const rows = splitBy(splitType, totalPaise, splits)
    return { shares: Object.fromEntries(rows.map((row) => [row.memberId, row.sharePaise])), error: null }
  } catch (error) {
    return { shares: {}, error: splitMessage(error) }
  }
}

/** What the payers cover so far, and what's left: { paidPaise, leftPaise } (null when the amount is invalid). */
export function payerProgress(form) {
  const totalPaise = paiseOrNull(form.amount)
  const paidPaise = form.payerRows.reduce((sum, row) => sum + (paiseOrNull(row.amount) ?? 0), 0)
  return { paidPaise, leftPaise: totalPaise === null ? null : totalPaise - paidPaise }
}

const text = (max) =>
  z
    .string()
    .trim()
    .max(max, { error: `Use ${max.toLocaleString('en-IN')} characters or fewer.` })

export const expenseSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, { error: 'Enter a title, like “Hotel” or “Petrol”.' })
      .max(120, { error: 'Use 120 characters or fewer.' }),
    amount: z
      .string()
      .trim()
      .refine(isMoney, { error: 'Enter an amount like 1200 or 1200.50 (at most 2 decimals).' })
      .refine((value) => !isMoney(value) || (paiseOrNull(value) ?? 0) > 0, {
        error: 'The amount must be greater than zero.',
      })
      .refine((value) => !isMoney(value) || (paiseOrNull(value) ?? Infinity) <= MAX_EXPENSE_PAISE, {
        error: 'That amount is too large.',
      }),
    categoryId: z.string().min(1, { error: 'Choose a category.' }),
    expenseDate: z.string().refine(isISODate, { error: 'Choose the date.' }),
    description: text(2000),
    notes: text(2000),
    payerMode: z.enum(['fund', 'single', 'multiple']),
    payerId: z.string(),
    payerRows: z.array(z.object({ memberId: z.string(), amount: z.string() })),
    splitType: z.enum(['equal', 'custom', 'percentage', 'weighted']),
    shareRows: z.array(
      z.object({
        memberId: z.string(),
        name: z.string().optional(),
        selected: z.boolean(),
        amount: z.string(),
        percent: z.string(),
        weight: z.string(),
      }),
    ),
  })
  .superRefine((form, ctx) => {
    const issue = (path, message) => ctx.addIssue({ code: 'custom', path, message })
    const totalPaise = paiseOrNull(form.amount)

    // Payers
    if (form.payerMode === 'single') {
      if (!form.payerId) issue(['payerId'], 'Choose who paid.')
    } else if (form.payerMode === 'multiple') {
      let any = false
      form.payerRows.forEach((row, index) => {
        const value = String(row.amount ?? '').trim()
        if (value === '') return
        any = true
        const paise = paiseOrNull(value)
        if (paise === null) issue(['payerRows', index, 'amount'], 'At most 2 decimals.')
        else if (paise === 0) issue(['payerRows', index, 'amount'], 'Leave it empty if they paid nothing.')
      })
      if (!any) issue(['payerRows'], 'Enter how much each person paid.')
      else if (totalPaise) {
        const { leftPaise } = payerProgress(form)
        if (leftPaise !== 0) issue(['payerRows'], 'What the payers paid must add up to the amount.')
      }
    }

    // Shares, per field first, then the engine on the whole split
    const selected = form.shareRows.map((row, index) => ({ row, index })).filter(({ row }) => row.selected)
    if (!selected.length) {
      issue(['shareRows'], 'Select at least one person to share this expense.')
      return
    }
    const fieldChecks = {
      custom: ['amount', MONEY_FORMAT, 'At most 2 decimals.'],
      percentage: ['percent', PERCENT_FORMAT, 'Up to 100, at most 2 decimals.'],
      weighted: ['weight', WEIGHT_FORMAT, 'At most 3 decimals.'],
    }[form.splitType]
    let fieldErrors = false
    if (fieldChecks) {
      const [key, format, message] = fieldChecks
      for (const { row, index } of selected) {
        if (!format.test(String(row[key] ?? '').trim())) {
          issue(['shareRows', index, key], message)
          fieldErrors = true
        }
      }
    }
    if (fieldErrors || !totalPaise) return

    const { error } = previewSplit(form)
    if (error) {
      issue(['shareRows'], error)
      return
    }
    // Final gate, same as the server: payments = amount = shares.
    if (form.payerMode === 'single' && !form.payerId) return
    try {
      const values = toExpenseValues(form)
      const { shares } = previewSplit(form)
      validateExpense({
        amountPaise: totalPaise,
        payments: values.payments.map((p) => ({ memberId: p.memberId, amountPaise: toPaise(p.amount) })),
        splits: Object.entries(shares).map(([memberId, sharePaise]) => ({ memberId, sharePaise })),
        eventMemberIds: new Set([...form.shareRows.map((row) => row.memberId), FUND_PAYER_ID]),
      })
    } catch (error) {
      if (error instanceof MoneyError && error.code === 'PAYMENT_TOTAL_MISMATCH') {
        if (form.payerMode === 'multiple') return // already reported on payerRows
      }
      issue(['shareRows'], splitMessage(error))
    }
  })
