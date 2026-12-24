import { rateError } from '@/utils/childRates'

/** The adult/child choice in the add and edit forms: { isChild, childRate } (null: the event's rate). */
export const ADULT = { isChild: false, childRate: null }

export const childValueOf = (member) => ({ isChild: Boolean(member?.is_child), childRate: member?.child_rate ?? null })

/** An error for the rate being typed, or null. */
export const childValueError = ({ isChild, childRate }) => (isChild && childRate !== null ? rateError(childRate) : null)

export const sameChildValue = (a, b) =>
  a.isChild === b.isChild && (!a.isChild || String(a.childRate ?? '') === String(b.childRate ?? ''))
