import { formatDate } from '@/utils/dates'
import { toPaise } from '@/utils/money'
import { memberKeys, memberSchema } from '@/validations/member.schemas'

/**
 * Which member actions to show (spec §4, references/roles-and-routes.md).
 * This only decides what the UI offers; every action is re-checked by its
 * RPC on the server.
 *
 * @param me     the viewer's membership { id, role }
 * @param member a roster row from list_event_members
 */
export function memberActions(me, member) {
  const none = {
    makeAdmin: false,
    makeParticipant: false,
    makeOrganizer: false,
    createInvite: false,
    revokeInvite: false,
    remove: false,
    leave: false,
  }
  if (!me || !member) return none
  const current = member.status === 'invited' || member.status === 'active'
  if (!current) return none

  const isSelf = member.id === me.id
  if (isSelf) return { ...none, leave: me.role !== 'organizer' }

  const organizer = me.role === 'organizer'
  const manager = organizer || me.role === 'admin'
  const unlinked = member.status === 'invited' && !member.user_id
  const target = member.role

  return {
    makeAdmin: organizer && target === 'participant',
    makeParticipant: organizer && target === 'admin',
    makeOrganizer: organizer && target !== 'organizer' && member.status === 'active' && Boolean(member.user_id),
    createInvite: manager && unlinked,
    revokeInvite: manager && unlinked && member.invitation_status === 'pending' && Boolean(member.invitation_id),
    remove: target !== 'organizer' && (organizer || (manager && target === 'participant')),
    leave: false,
  }
}

/**
 * Whether `me` may change `member`'s name and contact details (mirrors
 * update_event_member): the organizer edits anyone current; an admin edits
 * participants and themselves.
 */
export function canEditMember(me, member) {
  if (!me || !member || !['invited', 'active'].includes(member.status)) return false
  if (me.role === 'organizer') return true
  return me.role === 'admin' && (member.role === 'participant' || member.id === me.id)
}

export function hasAnyAction(actions) {
  return Object.values(actions).some(Boolean)
}

export const canManageMembers = (role) => role === 'organizer' || role === 'admin'

/** Current members first (as the server sorts them), then former ones. */
export function splitRoster(roster) {
  const current = []
  const former = []
  for (const member of roster ?? []) {
    if (member.status === 'invited' || member.status === 'active') current.push(member)
    else former.push(member)
  }
  return { current, former }
}

export function matchesMemberSearch(member, q) {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  return [member.display_name, member.email, member.phone].filter(Boolean).some((v) => v.toLowerCase().includes(needle))
}

/**
 * Validates the reviewed rows: field rules from memberSchema, plus names,
 * emails and phones that are already in the event or repeated in the list.
 * Returns { [index]: { field: message } }.
 */
export function reviewContactRows(rows, roster = []) {
  const errors = {}
  const taken = { name: new Set(), email: new Set(), phone: new Set() }
  for (const member of roster) {
    if (member.status !== 'invited' && member.status !== 'active') continue
    const keys = memberKeys(member)
    if (keys.name) taken.name.add(keys.name)
    if (keys.email) taken.email.add(keys.email)
    if (keys.phone) taken.phone.add(keys.phone)
  }
  rows.forEach((row, index) => {
    const rowErrors = {}
    const parsed = memberSchema.safeParse(row)
    if (!parsed.success) {
      for (const issue of parsed.error.issues) rowErrors[issue.path[0]] ??= issue.message
    }
    const keys = memberKeys(row)
    if (!rowErrors.displayName && taken.name.has(keys.name))
      rowErrors.displayName = 'Someone with this name is already in the event.'
    if (!rowErrors.email && keys.email && taken.email.has(keys.email))
      rowErrors.email = 'This email is already in the event.'
    if (!rowErrors.phone && keys.phone && taken.phone.has(keys.phone))
      rowErrors.phone = 'This number is already in the event.'
    if (keys.name) taken.name.add(keys.name)
    if (keys.email) taken.email.add(keys.email)
    if (keys.phone) taken.phone.add(keys.phone)
    if (Object.keys(rowErrors).length) errors[index] = rowErrors
  })
  return errors
}

/** What this person paid personally towards each approved expense, newest first. */
export function personalPayments(expenses, memberId) {
  const rows = []
  for (const e of expenses ?? []) {
    if (e.status !== 'approved') continue
    for (const p of e.payments ?? []) {
      if (p.source !== 'fund' && p.member_id === memberId) {
        rows.push({ id: `${e.id}:${memberId}`, title: e.title, date: e.expense_date, amountPaise: toPaise(p.amount) })
      }
    }
  }
  return rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

/**
 * "Several people at once": one person per line, "Name" or "Name, mobile".
 * Blank lines are skipped. Returns { people, problems } where problems are
 * "Line n: message" strings (field rules, and names or numbers already in
 * the event or repeated in the list). At most 50 people, like the server.
 */
export function parsePeopleList(text, roster = []) {
  const lines = (text ?? '')
    .split(/\r?\n/)
    .map((line, index) => ({ line: line.trim(), number: index + 1 }))
    .filter((row) => row.line)
  const people = lines.map(({ line }) => {
    const [name, ...rest] = line.split(',')
    return { displayName: name.trim(), phone: rest.join(',').trim(), email: '', role: 'participant', notes: '' }
  })
  const problems = []
  if (people.length > 50) problems.push('Add at most 50 people at a time.')
  const errors = reviewContactRows(people, roster)
  for (const [index, fields] of Object.entries(errors)) {
    problems.push(`Line ${lines[index].number}: ${Object.values(fields)[0]}`)
  }
  return { people, problems }
}

/** Whether someone has joined with an account, as a badge tone and label. */
export function joinState(member) {
  if (member.status === 'active') return { tone: 'receive', label: 'Joined' }
  if (member.status === 'invited') return { tone: 'pending', label: 'Not joined yet' }
  if (member.status === 'left') return { tone: 'muted', label: 'Left' }
  return { tone: 'muted', label: 'Removed' }
}

/** Invitation details are only sent to the organizer and admins. */
export function inviteNote(member, isManager) {
  if (!isManager || member.status !== 'invited' || member.user_id) return null
  switch (member.invitation_status) {
    case 'pending':
      return `Invite link sent · expires ${formatDate(member.invitation_expires_at?.slice(0, 10)) ?? 'soon'}`
    case 'expired':
      return 'Invite link expired'
    case 'revoked':
      return 'Invite link cancelled'
    default:
      return 'No invite link yet'
  }
}

/** The Participants page shows people as a card list or a table; the choice is kept on this device. */
export const MEMBER_VIEWS = [
  { value: 'list', label: 'List' },
  { value: 'table', label: 'Table' },
]
export const MEMBER_VIEW_KEY = 'eventsplit.membersView'
