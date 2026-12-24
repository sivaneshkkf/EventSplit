/**
 * Fixed lists and limits shared by the UI. The database enforces the same
 * values with CHECK constraints (supabase/migrations), so keep them in step.
 */

export const APP_NAME = 'EventSplit'
export const APP_TAGLINE = 'Plan Together. Spend Together. Split Fairly.'

export const DEFAULT_CURRENCY = 'INR'

export const ROLES = Object.freeze({
  ORGANIZER: 'organizer',
  ADMIN: 'admin',
  PARTICIPANT: 'participant',
})

export const ROLE_LABELS = {
  organizer: 'Organizer',
  admin: 'Admin',
  participant: 'Participant',
}

export const EVENT_STATUSES = ['draft', 'upcoming', 'active', 'completed', 'cancelled', 'archived']
export const EXPENSE_STATUSES = ['pending', 'approved', 'rejected', 'voided']
export const SETTLEMENT_STATUSES = ['pending', 'confirmed', 'rejected', 'cancelled']
export const MEMBER_STATUSES = ['invited', 'active', 'left', 'removed']
export const INVITATION_STATUSES = ['pending', 'accepted', 'expired', 'revoked']

export const EVENT_TYPES = [
  { value: 'travel', label: 'Travel' },
  { value: 'tour', label: 'Tour' },
  { value: 'bike_trip', label: 'Bike Trip' },
  { value: 'road_trip', label: 'Road Trip' },
  { value: 'family_function', label: 'Family Function' },
  { value: 'birthday_party', label: 'Birthday Party' },
  { value: 'wedding', label: 'Wedding' },
  { value: 'office_outing', label: 'Office Outing' },
  { value: 'sports', label: 'Sports' },
  { value: 'camping', label: 'Camping' },
  { value: 'picnic', label: 'Picnic' },
  { value: 'other', label: 'Other' },
]

/** Label for an event type value, e.g. 'bike_trip' → 'Bike Trip'. */
export function eventTypeLabel(value) {
  return EVENT_TYPES.find((type) => type.value === value)?.label ?? 'Other'
}

/**
 * Currencies offered for an event (spec §5.3: INR by default, more later).
 * All use 2 decimal places, which the money engine (integer paise) assumes.
 */
export const CURRENCIES = [
  { value: 'INR', label: 'INR – Indian Rupee (₹)' },
  { value: 'USD', label: 'USD – US Dollar ($)' },
  { value: 'EUR', label: 'EUR – Euro (€)' },
  { value: 'GBP', label: 'GBP – British Pound (£)' },
  { value: 'AED', label: 'AED – UAE Dirham' },
  { value: 'SGD', label: 'SGD – Singapore Dollar' },
  { value: 'THB', label: 'THB – Thai Baht' },
  { value: 'MYR', label: 'MYR – Malaysian Ringgit' },
  { value: 'LKR', label: 'LKR – Sri Lankan Rupee' },
  { value: 'NPR', label: 'NPR – Nepalese Rupee' },
  { value: 'AUD', label: 'AUD – Australian Dollar' },
  { value: 'CAD', label: 'CAD – Canadian Dollar' },
]

/** Event statuses with the wording used in the status picker. */
export const EVENT_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft', description: 'Still being planned.' },
  { value: 'upcoming', label: 'Upcoming', description: "Planned and hasn't started yet." },
  { value: 'active', label: 'Active', description: 'Happening now.' },
  { value: 'completed', label: 'Completed', description: "It's over. Time to settle up." },
  { value: 'cancelled', label: 'Cancelled', description: "Called off. It won't take place." },
  { value: 'archived', label: 'Archived', description: 'Kept for the record, out of the way.' },
]

/** Event cover image (bucket event-covers, migration 20261217130000). */
export const EVENT_COVER_MAX_BYTES = 5 * 1024 * 1024
export const EVENT_COVER_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** Private bucket for member photos and group covers: {owner's user id}/{uuid}.{ext}. Same limits as event covers. */
export const MEMBER_IMAGE_BUCKET = 'member-images'

export const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'other', label: 'Other' },
]

/** Decided with the user (README, "Decisions"). */
export const INVITATION_LIFETIME_DAYS = 7
/** Private bucket for receipts (spec §6.7): {event_id}/{expense_id}/{uuid}.{ext}. */
export const RECEIPT_BUCKET = 'expense-receipts'
export const RECEIPT_URL_TTL_SECONDS = 10 * 60
/** Private bucket for payment proofs (spec §9.2): {event_id}/{settlement_id}/{uuid}.{ext}. */
export const PROOF_BUCKET = 'settlement-proofs'
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024
export const RECEIPTS_PER_EXPENSE = 5
export const RECEIPT_MIME_TYPES = ['image/jpeg', 'image/png', 'application/pdf']

export const PASSWORD_MIN_LENGTH = 8

/** Private bucket for collection payment receipts: {event_id}/{collection_payment_id}/{uuid}.{ext}. */
export const COLLECTION_RECEIPT_BUCKET = 'collection-receipts'
/** Refunds can also be "carried forward" to a later event instead of paid out. */
export const REFUND_METHODS = [...PAYMENT_METHODS, { value: 'carried_forward', label: 'Carried forward' }]

/** Stands for the event fund wherever an expense's payers are listed (it is an account, not a member). */
export const FUND_PAYER_ID = 'fund'
