import { splitEqual, toPaise } from '@/utils/money'
import { toExpenseValues } from '@/validations/expense.schemas'
import { expenseCandidates, expensePermissions, expenseToForm } from './expenseRules'

/**
 * People who were added after the expenses were saved. An expense is shared by
 * the people chosen when it was saved, so someone new shares none of them until
 * a manager adds them. Pure rules; saving goes through update_expense.
 */

const CURRENT = ['invited', 'active']
const OPEN = ['pending', 'approved']

const sharers = (expense) => new Set((expense.splits ?? []).map((s) => s.member_id))

const isEqual = (expense) => (expense.splits?.[0]?.split_type ?? 'equal') === 'equal'
const addedAfter = (member, expense) => Date.parse(member.created_at) > Date.parse(expense.created_at)
const current = (roster) => (roster ?? []).filter((m) => CURRENT.includes(m.status))

/** Every one of `members` shares the expense, apart from those added to the event after it was saved. */
const sharedByAll = (expense, members) => {
  const already = sharers(expense)
  return members.every((m) => already.has(m.id) || addedAfter(m, expense))
}

/**
 * Roster members now in the event who are missing from expenses: those who
 * share none at all (`noShare`), and those added after an equal expense that
 * everybody in the event at the time shares. Leaving someone out on purpose,
 * when they were already there, is not reported. Empty while there are no
 * pending or approved expenses.
 */
export function leftOutPeople(roster, expenses) {
  const open = (expenses ?? []).filter((e) => OPEN.includes(e.status))
  if (!open.length) return []
  const members = current(roster)
  const included = new Set(open.flatMap((e) => [...sharers(e)]))
  const forAll = open.filter((e) => isEqual(e) && sharedByAll(e, members))
  return members
    .map((m) => ({ ...m, noShare: !included.has(m.id) }))
    .filter((m) => m.noShare || forAll.some((e) => !sharers(e).has(m.id)))
}

/**
 * The equally split expenses `me` may change, each with whether everybody else
 * who was in the event then shares it (`everyone`: those are the ones a new
 * person most likely belongs in). `others` counts the expenses with custom
 * amounts, percentages or weights: nobody can be added without deciding how.
 */
export function includableExpenses(me, roster, expenses, people) {
  const added = new Set(people.map((m) => m.id))
  const rest = current(roster).filter((m) => !added.has(m.id))
  const open = (expenses ?? []).filter((e) => OPEN.includes(e.status) && expensePermissions(me, e).edit)
  const equal = open.filter(isEqual)
  return {
    options: equal.map((expense) => ({ expense, everyone: sharedByAll(expense, rest) })),
    others: open.length - equal.length,
  }
}

/**
 * What adding these people does to one expense: { added (ids not in it yet),
 * before, after }, each side as { count, paise, exact }. When the amount
 * doesn't divide evenly, `paise` is the smaller share and `exact` is false.
 */
export function includePreview(expense, addIds) {
  const already = [...sharers(expense)]
  const added = addIds.filter((id) => !already.includes(id))
  const totalPaise = toPaise(expense.amount)
  const shareOf = (ids) => {
    const shares = splitEqual(totalPaise, ids).map((row) => row.sharePaise)
    return { count: ids.length, paise: Math.min(...shares), exact: Math.min(...shares) === Math.max(...shares) }
  }
  return { added, before: shareOf(already), after: shareOf([...already, ...added]) }
}

/** The expense's values for update_expense with these people sharing it too; everything else is kept. */
export function valuesWithPeople(expense, roster, addIds) {
  const form = expenseToForm(expense, expenseCandidates(roster, expense))
  const shareRows = form.shareRows.map((row) => (addIds.includes(row.memberId) ? { ...row, selected: true } : row))
  return toExpenseValues({ ...form, shareRows })
}
