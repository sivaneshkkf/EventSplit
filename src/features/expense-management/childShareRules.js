import { memberRate, memberWeight } from '@/utils/childRates'
import {
  currentMembers,
  editableExpenses,
  fullPart,
  isUsualSplit,
  sharedByAll,
  sharesFor,
  weightsOf,
} from './shareWeights'

/**
 * Saved expenses where a child doesn't pay their rate. Nothing changes by
 * itself: a manager sees the new shares and decides.
 */

/**
 * The expenses `me` may change whose shares would be different at the
 * children's rates: { options, others }.
 *
 * `changed`: people whose rate was just changed, [{ id, before }] with the
 * percentage they paid until then (someone who was free may join the expenses
 * everybody shares). Without it: every child now in the event, and only
 * expenses split the normal way, so weights chosen by hand are left alone.
 *
 * Each option: { expense, usual (split the normal way), weights (the new
 * ones), people ([{ member, before, after }] in paise, those whose rate
 * decides), adult ({ before, after } full parts, or null) }. `others` counts
 * the expenses of these people with custom amounts or percentages.
 */
export function childShareOptions(me, roster, expenses, changed = null) {
  const members = new Map((roster ?? []).map((m) => [m.id, m]))
  const targets = changed
    ? changed.map((c) => members.get(c.id)).filter(Boolean)
    : currentMembers(roster).filter((m) => m.is_child)
  const options = []
  let others = 0
  if (!targets.length) return { options, others }

  const ids = new Set(targets.map((m) => m.id))
  const wasFree = new Set((changed ?? []).filter((c) => c.before === 0).map((c) => c.id))
  const rest = currentMembers(roster).filter((m) => !ids.has(m.id))

  for (const expense of editableExpenses(me, expenses)) {
    const before = weightsOf(expense)
    if (!before) {
      if (expense.splits.some((s) => ids.has(s.member_id))) others += 1
      continue
    }
    const usual = isUsualSplit(expense, roster, changed ? ids : undefined)
    if (!changed && !usual) continue

    const weights = new Map(before)
    for (const member of targets) {
      const weight = memberWeight(member)
      if (before.has(member.id)) {
        if (weight) weights.set(member.id, weight)
        else weights.delete(member.id)
      } else if (weight && wasFree.has(member.id) && usual && sharedByAll(expense, rest)) {
        weights.set(member.id, weight)
      }
    }
    if (!weights.size) continue // nobody else shares it: somebody has to

    const was = sharesFor(expense, before)
    const will = sharesFor(expense, weights)
    const people = targets
      .map((member) => ({ member, before: was.get(member.id) ?? 0, after: will.get(member.id) ?? 0 }))
      .filter((row) => row.before !== row.after)
    if (!people.length) continue

    const adultBefore = fullPart(was, before, ids)
    const adultAfter = fullPart(will, weights, ids)
    const adult = adultBefore && adultAfter ? { before: adultBefore, after: adultAfter } : null
    options.push({ expense, usual, weights, people, adult })
  }
  return { options, others }
}

/** The children in these options, once each. */
export const peopleInOptions = (options) => [
  ...new Map(options.flatMap((o) => o.people).map(({ member }) => [member.id, member])).values(),
]

/** "Keep as they are" holds for a person until their rate changes again. */
export const keepToken = (member) => `${member.id}:${memberRate(member)}`
