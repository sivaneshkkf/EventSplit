import { memberWeight } from '@/utils/childRates'
import { splitWeighted, toPaise } from '@/utils/money'
import { toExpenseValues } from '@/validations/expense.schemas'
import { expenseCandidates, expensePermissions, expenseToForm } from './expenseRules'

/**
 * Saved expenses seen as weights: what adding people to them, or giving
 * children their rate, does to everybody's share. Pure rules; saving goes
 * through update_expense, which works the shares out again.
 */

const CURRENT = ['invited', 'active']
const OPEN = ['pending', 'approved']

export const currentMembers = (roster) => (roster ?? []).filter((m) => CURRENT.includes(m.status))
export const openExpenses = (expenses) => (expenses ?? []).filter((e) => OPEN.includes(e.status))
/** The pending and approved expenses `me` may change. */
export const editableExpenses = (me, expenses) => openExpenses(expenses).filter((e) => expensePermissions(me, e).edit)

export const sharers = (expense) => new Set((expense.splits ?? []).map((s) => s.member_id))
const addedAfter = (member, expense) => Date.parse(member.created_at) > Date.parse(expense.created_at)

/** Member id → weight (1 each when it's split equally); null for custom amounts and percentages. */
export function weightsOf(expense) {
  const splits = expense.splits ?? []
  const type = splits[0]?.split_type ?? 'equal'
  if (type !== 'equal' && type !== 'weighted') return null
  return new Map(splits.map((s) => [s.member_id, type === 'equal' ? 1 : Number(s.weight)]))
}

/** Member id → share in paise with these weights. */
export const sharesFor = (expense, weights) =>
  new Map(
    splitWeighted(
      toPaise(expense.amount),
      [...weights].map(([memberId, weight]) => ({ memberId, weight: String(weight) })),
    ).map((row) => [row.memberId, row.sharePaise]),
  )

/**
 * The normal way to share: one part for every adult. Children may count for
 * less. `ignore`: member ids whose weight says nothing (their rate just changed).
 */
export function isUsualSplit(expense, roster, ignore = new Set()) {
  const weights = weightsOf(expense)
  if (!weights) return false
  const children = new Set((roster ?? []).filter((m) => m.is_child).map((m) => m.id))
  return [...weights].every(([id, weight]) => weight === 1 || children.has(id) || ignore.has(id))
}

/** Every one of `members` shares the expense, apart from free children and people added to the event after it was saved. */
export function sharedByAll(expense, members) {
  const already = sharers(expense)
  return members.every((m) => already.has(m.id) || memberWeight(m) === 0 || addedAfter(m, expense))
}

/** What a full part costs: { paise, exact }. When it doesn't divide evenly, the smaller share and exact: false. */
export function fullPart(shares, weights, skip = new Set()) {
  const full = [...weights].filter(([id, weight]) => weight === 1 && !skip.has(id)).map(([id]) => shares.get(id))
  if (!full.length) return null
  return { paise: Math.min(...full), exact: Math.min(...full) === Math.max(...full) }
}

/** The expense's values for update_expense, shared by exactly these people at these weights; everything else is kept. */
export function valuesWithWeights(expense, roster, weights) {
  const form = expenseToForm(expense, expenseCandidates(roster, expense))
  const shareRows = form.shareRows.map((row) => ({
    ...row,
    selected: weights.has(row.memberId),
    weight: String(weights.get(row.memberId) ?? 1),
  }))
  const splitType = [...weights.values()].every((weight) => weight === 1) ? 'equal' : 'weighted'
  return toExpenseValues({ ...form, splitType, shareRows })
}
