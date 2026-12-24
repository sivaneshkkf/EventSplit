import { memberWeight } from '@/utils/childRates'
import {
  currentMembers,
  editableExpenses,
  fullPart,
  isUsualSplit,
  openExpenses,
  sharedByAll,
  sharers,
  sharesFor,
  valuesWithWeights,
  weightsOf,
} from './shareWeights'

/**
 * People who were added after the expenses were saved. An expense is shared by
 * the people chosen when it was saved, so someone new shares none of them until
 * a manager adds them. Free children never share, so they are never missing.
 */

const paying = (roster) => currentMembers(roster).filter((m) => memberWeight(m) > 0)

/**
 * Roster members now in the event who are missing from expenses: those who
 * share none at all (`noShare`), and those added after a normally split
 * expense that everybody in the event at the time shares. Leaving someone out
 * on purpose, when they were already there, is not reported. Empty while
 * there are no pending or approved expenses.
 */
export function leftOutPeople(roster, expenses) {
  const open = openExpenses(expenses)
  if (!open.length) return []
  const members = paying(roster)
  const included = new Set(open.flatMap((e) => [...sharers(e)]))
  const forAll = open.filter((e) => isUsualSplit(e, roster) && sharedByAll(e, members))
  return members
    .map((m) => ({ ...m, noShare: !included.has(m.id) }))
    .filter((m) => m.noShare || forAll.some((e) => !sharers(e).has(m.id)))
}

/**
 * The normally split expenses `me` may change, each with whether everybody
 * else who was in the event then shares it (`everyone`: those are the ones a
 * new person most likely belongs in). `others` counts the expenses with custom
 * amounts, percentages or weights: nobody can be added without deciding how.
 */
export function includableExpenses(me, roster, expenses, people) {
  const added = new Set(people.map((m) => m.id))
  const rest = paying(roster).filter((m) => !added.has(m.id))
  const open = editableExpenses(me, expenses)
  const usual = open.filter((e) => isUsualSplit(e, roster))
  return {
    options: usual.map((expense) => ({ expense, everyone: sharedByAll(expense, rest) })),
    others: open.length - usual.length,
  }
}

/** The expense's weights with these people in it too: an adult counts as 1, a child at their rate. */
function weightsWith(expense, roster, addIds) {
  const members = new Map((roster ?? []).map((m) => [m.id, m]))
  const weights = weightsOf(expense)
  for (const id of addIds) if (!weights.has(id)) weights.set(id, memberWeight(members.get(id)) || 1)
  return weights
}

/**
 * What adding these people does to one expense: { added (ids not in it yet),
 * gains (id → their new share in paise), mixed (not everyone pays the same
 * part), before, after }. Each side is { count, paise, exact }: the people
 * sharing, and what a full part costs (the smallest share if nobody has one).
 */
export function includePreview(expense, addIds, roster = []) {
  const side = (weights, shares) => {
    return {
      count: weights.size,
      ...(fullPart(shares, weights) ?? { paise: Math.min(...shares.values()), exact: false }),
    }
  }
  const already = weightsOf(expense)
  const added = addIds.filter((id) => !already.has(id))
  const weights = weightsWith(expense, roster, addIds)
  const shares = sharesFor(expense, weights)
  return {
    added,
    gains: new Map(added.map((id) => [id, shares.get(id)])),
    mixed: [...weights.values()].some((weight) => weight !== 1),
    before: side(already, sharesFor(expense, already)),
    after: side(weights, shares),
  }
}

/** The expense's values for update_expense with these people sharing it too; everything else is kept. */
export const valuesWithPeople = (expense, roster, addIds) =>
  valuesWithWeights(expense, roster, weightsWith(expense, roster, addIds))
