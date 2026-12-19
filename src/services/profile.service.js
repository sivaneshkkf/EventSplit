import { requireSupabase } from './supabase'

const PROFILE_COLUMNS = 'id, full_name, email, phone, avatar_url, created_at, updated_at'

/**
 * Reads the signed-in user's profile. RLS only returns the caller's own row,
 * and the row is created by the sign-up trigger, so a missing row means the
 * migrations were not applied before the account was created.
 */
export async function getMyProfile(userId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).maybeSingle()
  if (error) throw error
  return data
}

/**
 * Updates the editable profile fields. The database only grants UPDATE on
 * full_name, phone and avatar_url, so email and id cannot be changed here.
 */
export async function updateMyProfile(userId, { fullName, phone }) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('profiles')
    .update({ full_name: fullName, phone: phone || null })
    .eq('id', userId)
    .select(PROFILE_COLUMNS)
    .single()
  if (error) throw error
  return data
}

const PREFERENCE_COLUMNS = 'default_currency, notification_preferences'

/**
 * The user's settings (spec §18 #43–45): the currency new events start with,
 * and the in-app notification types they turned off ({ type: false }).
 * Read apart from the profile so the profile still loads on a database that
 * doesn't have these columns yet.
 */
export async function getMyPreferences(userId) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.from('profiles').select(PREFERENCE_COLUMNS).eq('id', userId).maybeSingle()
  if (error) throw error
  return {
    defaultCurrency: data?.default_currency ?? 'INR',
    notificationPreferences: data?.notification_preferences ?? {},
  }
}

export async function updateMyPreferences(userId, { defaultCurrency, notificationPreferences }) {
  const supabase = requireSupabase()
  const changes = {}
  if (defaultCurrency !== undefined) changes.default_currency = defaultCurrency
  if (notificationPreferences !== undefined) changes.notification_preferences = notificationPreferences
  const { data, error } = await supabase
    .from('profiles')
    .update(changes)
    .eq('id', userId)
    .select(PREFERENCE_COLUMNS)
    .single()
  if (error) throw error
  return { defaultCurrency: data.default_currency, notificationPreferences: data.notification_preferences ?? {} }
}
