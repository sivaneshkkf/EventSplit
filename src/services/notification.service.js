import { requireSupabase } from './supabase'

const COLUMNS = 'id, event_id, title, message, type, is_read, created_at'
export const NOTIFICATION_PAGE_SIZE = 100

/**
 * The signed-in user's notifications, newest first (spec §17). RLS returns
 * only the caller's own rows; the database writes them, never the browser.
 */
export async function listNotifications({ limit = NOTIFICATION_PAGE_SIZE } = {}) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('notifications')
    .select(COLUMNS)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data
}

/** How many are unread (a count only, no rows). */
export async function countUnreadNotifications() {
  const supabase = requireSupabase()
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('is_read', false)
  if (error) throw error
  return count ?? 0
}

/** Marks one as read. The database only lets the owner change is_read. */
export async function markNotificationRead(id) {
  const supabase = requireSupabase()
  const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', id)
  if (error) throw error
}

/** Marks every unread notification of this user as read. */
export async function markAllNotificationsRead(userId) {
  const supabase = requireSupabase()
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false)
  if (error) throw error
}
