/**
 * Children's rates (migration 20261224150000): a child pays a whole
 * percentage of what an adult pays, for the collection and in shares.
 * Roster rows carry `is_child`, `child_rate` (their own, or null for the
 * event's) and `share_rate`, the percentage that applies (100 for adults).
 */

/** An event's rate before the organizer changes it. */
export const DEFAULT_CHILD_RATE = 50

/** What a roster member pays, as a percentage of a full part. */
export const memberRate = (member) => (member?.is_child ? (member.share_rate ?? DEFAULT_CHILD_RATE) : 100)

/** The same as a split weight: 1 for an adult, 0.5 for a child at half, 0 for a free one. */
export const memberWeight = (member) => memberRate(member) / 100

/** "free", "half" or "25%". */
export function rateText(rate) {
  if (rate === 0) return 'free'
  return rate === 50 ? 'half' : `${rate}%`
}

/** "Child · half", for badges and lines under a name. */
export const childLabel = (member) => `Child · ${rateText(memberRate(member))}`

/** A percentage of an amount in paise, rounded like the database (half a paisa up). */
export const paiseAtRate = (paise, rate) => Math.round((paise * rate) / 100)

/** An error message for a typed rate, or null. */
export function rateError(value) {
  const text = String(value ?? '').trim()
  return /^\d{1,3}$/.test(text) && Number(text) <= 100 ? null : 'Enter a whole number from 0 to 100.'
}
