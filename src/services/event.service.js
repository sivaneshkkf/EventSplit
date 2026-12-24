import { EVENT_COVER_MAX_BYTES, EVENT_COVER_MIME_TYPES } from '@/config/constants'
import { toParticipantPayload } from '@/features/groups/peopleRules'
import { paiseToDecimalString, toPaise } from '@/utils/money'
import { requireSupabase } from './supabase'

/**
 * Event data access (spec §5.3, §21). Reads go through RLS; creating and
 * deleting go through the security-definer RPCs in migration
 * 20261217130000_event_management.sql, which check the caller's role on the
 * server. Editing is a plain UPDATE that RLS limits to the organizer and a
 * trigger records in the audit log.
 */

export const EVENT_COLUMNS =
  'id, name, description, event_type, location, start_date, end_date, currency, budget, cover_image, status, require_expense_approval, created_by, created_at, updated_at'

const COVER_BUCKET = 'event-covers'
const COVER_URL_TTL_SECONDS = 60 * 60

/** Form values → the columns the database stores. */
function toEventColumns(values) {
  return {
    name: values.name.trim(),
    event_type: values.eventType,
    description: values.description?.trim() || null,
    location: values.location?.trim() || null,
    start_date: values.startDate,
    end_date: values.endDate || null,
    currency: values.currency,
    // Sent as an exact decimal string, never a float.
    budget: values.budget ? paiseToDecimalString(toPaise(values.budget)) : null,
    require_expense_approval: values.requireExpenseApproval,
  }
}

/** The caller's events with their role and member count (RPC list_my_events). */
export async function listMyEvents() {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('list_my_events')
  if (error) throw error
  return data ?? []
}

export async function getEvent(eventId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.from('events').select(EVENT_COLUMNS).eq('id', eventId).maybeSingle()
  if (error) throw error
  return data
}

/** Totals for the event header and overview (RPC get_event_summary). */
export async function getEventSummary(eventId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('get_event_summary', { p_event_id: eventId })
  if (error) throw error
  return (Array.isArray(data) ? data[0] : data) ?? null
}

/**
 * Creates the event and the caller's organizer membership in one transaction.
 * `requestId` is generated once per form, so a retried submit returns the
 * event it already created instead of making a duplicate. With `values.people`
 * the participants are added in the same transaction: names and contact
 * details only.
 */
export async function createEvent(values, { requestId, status }) {
  const supabase = requireSupabase()
  const columns = toEventColumns(values)
  // With an initial collection, the event and its collection settings are created in one transaction.
  const collection = values.collection?.enabled
    ? {
        enabled: true,
        collection_type: values.collection.collectionType,
        default_amount: paiseToDecimalString(toPaise(String(values.collection.defaultAmount).trim())),
        deadline: values.collection.deadline || null,
      }
    : null
  const people = values.people ?? []
  const rpc = people.length ? 'create_event_with_members' : collection ? 'create_event_with_collection' : 'create_event'
  const { data, error } = await supabase.rpc(rpc, {
    ...(collection || people.length ? { p_collection: collection } : {}),
    ...(people.length ? { p_members: people.map(toParticipantPayload) } : {}),
    p_name: columns.name,
    p_start_date: columns.start_date,
    p_event_type: columns.event_type,
    p_description: columns.description,
    p_location: columns.location,
    p_end_date: columns.end_date,
    p_currency: columns.currency,
    p_budget: columns.budget,
    p_require_expense_approval: columns.require_expense_approval,
    p_status: status,
    p_request_id: requestId,
  })
  if (error) throw error
  return data
}

/** Organizer only (RLS). Returns the updated row; no row means no permission. */
export async function updateEvent(eventId, patch) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('events')
    .update(patch)
    .eq('id', eventId)
    .select(EVENT_COLUMNS)
    .maybeSingle()
  if (error) throw error
  if (!data) {
    const denied = new Error("You don't have permission to change this event.")
    denied.code = '42501'
    throw denied
  }
  return data
}

export function updateEventDetails(eventId, values) {
  return updateEvent(eventId, toEventColumns(values))
}

export function updateEventStatus(eventId, status) {
  return updateEvent(eventId, { status })
}

/** Checks a chosen cover image before uploading it. Returns an error message or null. */
export function validateCoverFile(file) {
  if (!file) return null
  if (!EVENT_COVER_MIME_TYPES.includes(file.type)) return 'Choose a JPEG, PNG or WebP image.'
  if (file.size > EVENT_COVER_MAX_BYTES) return 'The image must be 5 MB or smaller.'
  return null
}

function coverExtension(file) {
  return { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type] ?? 'img'
}

/**
 * Uploads a new cover to {event_id}/{uuid}.{ext}, points the event at it,
 * then removes the old file. Storage policies allow this for the organizer.
 */
export async function setEventCover(eventId, file, previousPath = null) {
  const message = validateCoverFile(file)
  if (message) throw new Error(message)
  const supabase = requireSupabase()
  const path = `${eventId}/${crypto.randomUUID()}.${coverExtension(file)}`
  const { error: uploadError } = await supabase.storage
    .from(COVER_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false })
  if (uploadError) throw uploadError

  let event
  try {
    event = await updateEvent(eventId, { cover_image: path })
  } catch (error) {
    // Don't leave an orphaned file behind when the event can't be updated.
    await supabase.storage.from(COVER_BUCKET).remove([path])
    throw error
  }
  if (previousPath) await removeCoverFiles([previousPath])
  return event
}

export async function removeEventCover(eventId, path) {
  const event = await updateEvent(eventId, { cover_image: null })
  if (path) await removeCoverFiles([path])
  return event
}

/**
 * Best effort: a file left behind is harmless (private, and only members of
 * the event can read it), so a failed clean-up is logged, not shown.
 */
async function removeCoverFiles(paths) {
  const supabase = requireSupabase()
  const { error } = await supabase.storage.from(COVER_BUCKET).remove(paths)
  if (error) console.warn('Could not remove an old event cover', error)
}

/** Short-lived signed URLs for cover paths: { [path]: url }. The bucket is private. */
export async function getCoverUrls(paths) {
  const unique = [...new Set(paths.filter(Boolean))]
  if (!unique.length) return {}
  const supabase = requireSupabase()
  const { data, error } = await supabase.storage.from(COVER_BUCKET).createSignedUrls(unique, COVER_URL_TTL_SECONDS)
  if (error) throw error
  return Object.fromEntries((data ?? []).filter((item) => item.signedUrl).map((item) => [item.path, item.signedUrl]))
}

/**
 * Permanently deletes the event (organizer only; the RPC checks the role and
 * the typed name). Storage files can't be removed from SQL, so the cover is
 * removed first through the Storage API.
 */
export async function deleteEvent(eventId, confirmName, coverPath = null) {
  const supabase = requireSupabase()
  if (coverPath) await removeCoverFiles([coverPath])
  const { error } = await supabase.rpc('delete_event', { p_event_id: eventId, p_confirm_name: confirmName })
  if (error) throw error
}

/** Invited and active members, organizer first. */
export async function listEventMembers(eventId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('event_members')
    .select('id, user_id, display_name, role, status, joined_at, created_at')
    .eq('event_id', eventId)
    .in('status', ['invited', 'active'])
    .order('created_at', { ascending: true })
  if (error) throw error
  const order = { organizer: 0, admin: 1, participant: 2 }
  return (data ?? []).sort((a, b) => order[a.role] - order[b.role])
}

/** The event's activity feed, newest first. Each description already names who did it. */
export async function listEventActivity(eventId, { limit = 50 } = {}) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('event_activity')
    .select('id, actor_id, activity_type, description, metadata, created_at')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data ?? []
}
