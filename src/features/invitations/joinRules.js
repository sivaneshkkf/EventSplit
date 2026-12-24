/** Rules for the event's shared link: what the guest sees, and what a manager can approve. */

const clean = (name) =>
  String(name ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
const firstWord = (name) => clean(name).split(' ')[0]

/**
 * What to show someone who opened the shared link (`page` is get_join_link's
 * answer): 'unknown', 'member', 'waiting', 'closed', 'off' or 'choose'. A
 * request that is waiting counts even if the link was turned off since.
 */
export function joinView(page) {
  if (!page) return 'unknown'
  if (page.already_member) return 'member'
  if (page.status === 'closed') return 'closed'
  if (page.request?.status === 'pending') return 'waiting'
  return page.status === 'open' ? 'choose' : 'off'
}

/** The id of the name that is clearly yours: the same name, or the only one with your first name. Null if unsure. */
export function suggestedPerson(people, accountName) {
  const mine = clean(accountName)
  if (!mine) return null
  const same = people.filter((p) => clean(p.name) === mine)
  if (same.length) return same.length === 1 ? same[0].id : null
  const first = people.filter((p) => firstWord(p.name) === firstWord(mine))
  return first.length === 1 ? first[0].id : null
}

/** Names more than one person asked for: a Set of member ids. */
export function contestedNames(requests) {
  const seen = new Set()
  const twice = new Set()
  for (const { member_id } of requests ?? []) (seen.has(member_id) ? twice : seen).add(member_id)
  return twice
}

/** Only the organizer lets someone in as an admin. */
export const canApprove = (request, myRole) => myRole === 'organizer' || request.member_role === 'participant'

/** The requests "Approve all" can take: allowed for you, and nobody else asked for the same name. */
export function approvableTogether(requests, myRole) {
  const twice = contestedNames(requests)
  return (requests ?? []).filter((r) => canApprove(r, myRole) && !twice.has(r.member_id))
}
