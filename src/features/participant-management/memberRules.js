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
