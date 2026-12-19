import { isNetworkError } from '@/utils/errors'
import { requireSupabase } from './supabase'

/**
 * Supabase Auth wrappers. Components and hooks never call supabase.auth
 * directly; they go through these functions so errors are thrown (never
 * swallowed) and redirect URLs are built in one place.
 */

function appUrl(path) {
  return new URL(path, window.location.origin).toString()
}

function unwrap({ data, error }) {
  if (error) throw error
  return data
}

/**
 * Registers a user. The profile row is created by the `on_auth_user_created`
 * database trigger from `full_name` in the user metadata, never by the client.
 * When email confirmation is on (the default) `session` is null and the user
 * must click the link in the email, which brings them back to `redirectPath`.
 */
export async function signUp({ fullName, email, password, redirectPath = '/' }) {
  const supabase = requireSupabase()
  return unwrap(
    await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: appUrl(redirectPath),
      },
    }),
  )
}

export async function signIn({ email, password }) {
  const supabase = requireSupabase()
  return unwrap(await supabase.auth.signInWithPassword({ email, password }))
}

/**
 * Signs this device out. `scope: 'local'` clears the local session first and
 * then revokes this session's refresh token on the server, so signing out
 * still works offline (the default global scope keeps the session when the
 * request fails). If only the server call failed on the network, the user is
 * already signed out here, so that is not treated as an error.
 */
export async function signOut() {
  const supabase = requireSupabase()
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error && !isNetworkError(error)) throw error
}

export async function resendVerificationEmail({ email, redirectPath = '/' }) {
  const supabase = requireSupabase()
  return unwrap(
    await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: appUrl(redirectPath) },
    }),
  )
}

/** Sends the reset link. The link opens /reset-password with a recovery session. */
export async function sendPasswordResetEmail({ email }) {
  const supabase = requireSupabase()
  return unwrap(
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: appUrl('/reset-password'),
    }),
  )
}

/** Sets a new password for the signed-in (or recovery-session) user. */
export async function updatePassword({ password }) {
  const supabase = requireSupabase()
  return unwrap(await supabase.auth.updateUser({ password }))
}

/**
 * Subscribes to auth changes. The callback receives (event, session).
 * Supabase fires INITIAL_SESSION straight away, so this also loads the
 * persisted session. Returns an unsubscribe function.
 */
export function onAuthStateChange(callback) {
  const supabase = requireSupabase()
  const { data } = supabase.auth.onAuthStateChange(callback)
  return () => data.subscription.unsubscribe()
}
