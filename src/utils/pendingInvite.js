import { safeRedirectPath } from './redirect'

/**
 * Remembers the invitation someone opened until they join, so it isn't lost
 * while they create an account, confirm their email (which can open a new tab
 * or drop the address) or reset a password. Saved on this device only, and
 * dropped after seven days, the time an invite link lasts.
 */
const STORAGE_KEY = 'eventsplit.pendingInvite'
const KEEP_MS = 7 * 24 * 60 * 60 * 1000

// Invitation tokens are 32 random bytes, base64url-encoded (43 characters).
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/
const LINK_RE = /\/invite\/([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/

export function isInviteToken(value) {
  return typeof value === 'string' && TOKEN_RE.test(value)
}

/** The token in a pasted invite link, or in a whole message that contains one. Null if there is none. */
export function inviteTokenFrom(text) {
  const value = String(text ?? '').trim()
  return isInviteToken(value) ? value : (value.match(LINK_RE)?.[1] ?? null)
}

export function rememberInvite(token) {
  if (!isInviteToken(token)) return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ token, savedAt: Date.now() }))
  } catch {
    // Private mode or full storage: the address still carries the invitation.
  }
}

/** The token of the invitation waiting to be answered, or null. */
export function pendingInvite() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (!isInviteToken(saved?.token)) return null
    const age = Date.now() - saved.savedAt
    return age >= 0 && age < KEEP_MS ? saved.token : null
  } catch {
    return null
  }
}

/** Forgets the given invitation; a different one that was opened since stays. */
export function forgetInvite(token) {
  try {
    if (pendingInvite() === token || pendingInvite() === null) window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing was saved.
  }
}

/** Where to go after signing in: the `redirect` asked for, else the invitation that is waiting, else home. */
export function afterSignInPath(redirect) {
  const token = pendingInvite()
  return safeRedirectPath(redirect, token ? `/invite/${token}` : undefined)
}
