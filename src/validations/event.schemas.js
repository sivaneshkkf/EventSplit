import { z } from 'zod'
import { CURRENCIES, EVENT_TYPES } from '@/config/constants'
import { isISODate } from '@/utils/dates'
import { toPaise } from '@/utils/money'

/**
 * The create/edit event form (spec §5.3). The limits mirror the CHECK
 * constraints on public.events, so the server should never reject a value
 * this schema accepts.
 */

const optionalText = (max, message) => z.string().trim().max(max, { error: message })

const BUDGET_FORMAT = /^\d+(\.\d{1,2})?$/

/** numeric(14,2) holds up to 999,999,999,999.99. */
const MAX_BUDGET_PAISE = 99_999_999_999_999

function budgetFits(value) {
  try {
    return toPaise(value) <= MAX_BUDGET_PAISE
  } catch {
    return false // too many digits to represent exactly
  }
}

// Zod runs every refinement even after one fails, so the size check only
// looks at well-formed values (the format check reports the others).
const budget = z
  .string()
  .trim()
  .refine((value) => value === '' || BUDGET_FORMAT.test(value), {
    error: 'Enter an amount like 25000 or 25000.50 (at most 2 decimals).',
  })
  .refine((value) => !BUDGET_FORMAT.test(value) || budgetFits(value), { error: 'That budget is too large.' })

export const eventSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, { error: 'Enter a name for the event.' })
      .max(120, { error: 'Use 120 characters or fewer.' }),
    eventType: z.enum(
      EVENT_TYPES.map((type) => type.value),
      { error: 'Choose an event type.' },
    ),
    description: optionalText(2000, 'Use 2,000 characters or fewer.'),
    location: optionalText(200, 'Use 200 characters or fewer.'),
    startDate: z.string().refine(isISODate, { error: 'Choose a start date.' }),
    endDate: z.string().refine((value) => value === '' || isISODate(value), { error: 'Choose a valid end date.' }),
    currency: z.enum(
      CURRENCIES.map((currency) => currency.value),
      { error: 'Choose a currency.' },
    ),
    budget,
    requireExpenseApproval: z.boolean(),
  })
  .superRefine((values, ctx) => {
    if (values.endDate && isISODate(values.startDate) && values.endDate < values.startDate) {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: "The end date can't be before the start date." })
    }
  })

export const EVENT_FORM_DEFAULTS = {
  name: '',
  eventType: 'travel',
  description: '',
  location: '',
  startDate: '',
  endDate: '',
  currency: 'INR',
  budget: '',
  requireExpenseApproval: true,
}

/** An event row → form values. */
export function eventToFormValues(event) {
  return {
    name: event.name ?? '',
    eventType: event.event_type ?? 'other',
    description: event.description ?? '',
    location: event.location ?? '',
    startDate: event.start_date ?? '',
    endDate: event.end_date ?? '',
    currency: event.currency ?? 'INR',
    budget: event.budget === null || event.budget === undefined ? '' : String(event.budget),
    requireExpenseApproval: event.require_expense_approval ?? true,
  }
}
