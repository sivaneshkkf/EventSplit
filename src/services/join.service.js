import { requireSupabase } from './supabase'

/**
 * One link for everyone in an event. Opening it only lets a signed-in user ask
 * to join as one of the people already added; a manager's approval is what
 * gives access. The database checks the caller in every function.
 */
async function callRpc(name, args) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data
}

const firstRow = (data) => (Array.isArray(data) ? data[0] : data) ?? null

/** The event's live link, { token, created_at, created_by_name }, or null. Managers only. */
export const getEventJoinLink = async (eventId) =>
  firstRow(await callRpc('get_event_join_link', { p_event_id: eventId }))

/** Makes the event's link; one made before stops working. Managers only. */
export async function createEventJoinLink(eventId) {
  const link = firstRow(await callRpc('create_event_join_link', { p_event_id: eventId }))
  if (!link?.token) throw new Error("The link wasn't created. Please try again.")
  return link
}

export const disableEventJoinLink = (eventId) => callRpc('disable_event_join_link', { p_event_id: eventId })

/** People waiting to be let in, oldest first. Managers only. */
export const listJoinRequests = async (eventId) => (await callRpc('list_join_requests', { p_event_id: eventId })) ?? []

/** Lets people in, all or none. Returns how many: requests withdrawn meanwhile are skipped. */
export const approveJoinRequests = (eventId, requestIds) =>
  callRpc('approve_join_requests', { p_event_id: eventId, p_request_ids: requestIds })

export const rejectJoinRequest = (requestId) => callRpc('reject_join_request', { p_request_id: requestId })

/** What the link is for, the free names and your own request. `null` means the link is unknown. */
export const getJoinLink = async (token) => (await callRpc('get_join_link', { p_token: token })) ?? null

/** Asks to join as this person. Asking again with another name replaces the request. */
export const requestToJoin = (token, memberId) => callRpc('request_to_join', { p_token: token, p_member_id: memberId })

export const cancelJoinRequest = (requestId) => callRpc('cancel_join_request', { p_request_id: requestId })
