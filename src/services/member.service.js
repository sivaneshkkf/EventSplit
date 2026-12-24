import { requireSupabase } from './supabase'

/**
 * Loads the caller's active membership in an event, with the event's basic
 * details. RLS only returns rows for events the caller belongs to, so `null`
 * means "not a member" (or the event does not exist): the route guard sends
 * the user to /unauthorized. The role returned here is for UX only; every
 * write is re-checked on the server.
 */
export async function getMyMembership(eventId, userId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('event_members')
    .select(
      'id, event_id, role, status, display_name, event:events(id, name, description, event_type, location, status, currency, budget, cover_image, start_date, end_date, require_expense_approval, child_rate, created_at)',
    )
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .eq('status', 'active')
    .maybeSingle()
  if (error) throw error
  return data
}

/**
 * The event's roster with each member's invitation state (RPC
 * list_event_members). Phone and email come back only for the organizer and
 * admins, and for your own row; invitation details only for managers.
 */
export async function listMembers(eventId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('list_event_members', { p_event_id: eventId })
  if (error) throw error
  return data ?? []
}

/** Form rows → the shape add_event_members expects. */
function toMemberPayload({ displayName, phone, email, role, notes, profileId, save, isChild, childRate }) {
  return {
    display_name: displayName.trim(),
    phone: phone?.trim() || null,
    email: email?.trim() || null,
    notes: notes?.trim() || null,
    role: role || 'participant',
    // One of your saved members, or someone to keep there for next time.
    ...(profileId ? { member_profile_id: profileId } : {}),
    ...(save ? { save: true } : {}),
    // A child, at the event's rate unless the organizer gave them their own.
    ...(isChild ? { is_child: true, child_rate: childRate ?? null } : {}),
  }
}

/**
 * Changes a participant's name, mobile, email and notes (RPC
 * update_event_member). The organizer edits anyone; admins edit participants
 * and themselves. Same duplicate checks as adding; the change is logged.
 */
export async function updateMember(memberId, { displayName, phone, email, notes }) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('update_event_member', {
    p_member_id: memberId,
    p_display_name: displayName.trim(),
    p_phone: phone?.trim() || null,
    p_email: email?.trim() || null,
    p_notes: notes?.trim() || null,
  })
  if (error) throw error
  return data
}

/**
 * Adds people who don't have to have an account yet (manual entry or contact
 * picker). All or nothing: one invalid or duplicate person fails the batch.
 */
export async function addMembers(eventId, people) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('add_event_members', {
    p_event_id: eventId,
    p_members: people.map(toMemberPayload),
  })
  if (error) throw error
  return data ?? []
}

async function callRpc(name, args) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data
}

/** Makes someone a child (childRate null: at the event's rate) or an adult again. Organizer only. */
export const setMemberChild = (memberId, { isChild, childRate }) =>
  callRpc('set_member_child', {
    p_member_id: memberId,
    p_is_child: Boolean(isChild),
    p_child_rate: isChild && childRate !== null && childRate !== '' ? Number(childRate) : null,
  })

/** What children without their own rate pay, in percent. Organizer only. */
export const setEventChildRate = (eventId, rate) =>
  callRpc('set_event_child_rate', { p_event_id: eventId, p_rate: rate })

export const removeMember = (memberId) => callRpc('remove_event_member', { p_member_id: memberId })
export const leaveEvent = (eventId) => callRpc('leave_event', { p_event_id: eventId })
export const changeMemberRole = (memberId, role) =>
  callRpc('change_member_role', { p_member_id: memberId, p_role: role })
export const transferOwnership = (memberId) => callRpc('transfer_ownership', { p_member_id: memberId })
export const revokeInvitation = (invitationId) => callRpc('revoke_invitation', { p_invitation_id: invitationId })

/** Creates a new invite link for a member who hasn't joined. The token is only ever returned here. */
export async function createInvitation(memberId) {
  const data = await callRpc('create_invitation', { p_member_id: memberId })
  const row = Array.isArray(data) ? data[0] : data
  if (!row?.token) throw new Error("The invite link wasn't created. Please try again.")
  return { invitationId: row.invitation_id, token: row.token, expiresAt: row.expires_at }
}

/** What an invite link is for. `null` means the token is unknown. */
export async function getInvitation(token) {
  const data = await callRpc('get_invitation', { p_token: token })
  return (Array.isArray(data) ? data[0] : data) ?? null
}

/** Joins the event as the invited member. Returns the event id. */
export const acceptInvitation = (token) => callRpc('accept_invitation', { p_token: token })
