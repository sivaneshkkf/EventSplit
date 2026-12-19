/**
 * Turns any error thrown by a service into a short, user-facing message.
 * Used by toasts and inline error messages, so wording stays consistent
 * (spec §22). The original error is never swallowed: callers still log or
 * rethrow it where appropriate.
 */

const AUTH_MESSAGES = {
  invalid_credentials: 'Incorrect email or password.',
  email_not_confirmed: 'Please verify your email address first. Check your inbox for the link.',
  user_already_exists: 'An account with this email already exists. Try signing in instead.',
  email_exists: 'An account with this email already exists. Try signing in instead.',
  weak_password: 'That password is too weak. Use at least 8 characters with letters and numbers.',
  same_password: 'Your new password must be different from the old one.',
  over_email_send_rate_limit: 'Too many emails were sent. Please wait a minute and try again.',
  over_request_rate_limit: 'Too many attempts. Please wait a moment and try again.',
  signup_disabled: 'New sign-ups are currently disabled.',
  session_not_found: 'Your session has expired. Please sign in again.',
  refresh_token_not_found: 'Your session has expired. Please sign in again.',
  otp_expired: 'This link has expired or was already used. Request a new one.',
  email_address_invalid: 'That email address is not valid.',
  validation_failed: 'Please check the details you entered.',
}

const POSTGRES_MESSAGES = {
  42501: "You don't have permission to do that.",
  '42P01': 'The database tables are missing. Apply the Supabase migrations (see README).',
  PGRST205: 'The database tables are missing. Apply the Supabase migrations (see README).',
  // A column the app needs isn't there: the app was deployed before the latest migration.
  // A database function the app calls isn't there yet (same cause).
  PGRST202: "This needs a database update that isn't applied yet. Apply the latest Supabase migrations (see README).",
  42883: "This needs a database update that isn't applied yet. Apply the latest Supabase migrations (see README).",
  42703: "This needs a database update that isn't applied yet. Apply the latest Supabase migrations (see README).",
  PGRST116: 'That record was not found.',
  23505: 'This already exists.',
  '22P02': 'That record was not found.',
  P0001: null, // rule violations raised by our RPCs carry their own message
  PT409: null, // stale edit (optimistic locking): the RPC says what to do
}

export function isNetworkError(error) {
  if (!error) return false
  const msg = String(error.message ?? '')
  return (
    error.name === 'AuthRetryableFetchError' ||
    (error.name === 'TypeError' && /fetch|network/i.test(msg)) ||
    /Failed to fetch|NetworkError|Load failed/i.test(msg)
  )
}

export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback
  if (typeof error === 'string') return error

  if (error.code === 'SUPABASE_NOT_CONFIGURED') return error.message
  if (isNetworkError(error))
    return typeof navigator !== 'undefined' && navigator.onLine === false
      ? "You're offline. This needs a connection; try again when you're back online."
      : "Can't reach the server. Check your internet connection and try again."

  if (error.code && Object.hasOwn(AUTH_MESSAGES, error.code)) return AUTH_MESSAGES[error.code]
  // Our RPCs raise 42501 with a sentence that says why; Postgres' own wording starts with 'permission denied'.
  if (error.code === '42501' && error.message && !/^permission denied/i.test(error.message)) return error.message
  if (error.code && Object.hasOwn(POSTGRES_MESSAGES, error.code)) {
    return POSTGRES_MESSAGES[error.code] ?? error.message ?? fallback
  }

  // Older Auth responses only carry a message.
  if (/invalid login credentials/i.test(error.message ?? '')) return AUTH_MESSAGES.invalid_credentials
  if (/email not confirmed/i.test(error.message ?? '')) return AUTH_MESSAGES.email_not_confirmed

  return error.message || fallback
}
