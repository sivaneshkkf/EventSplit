import { safeRedirectPath } from './redirect'

/**
 * Remembers the invitation someone opened until they join, so it isn't lost
 * while they create an account, confirm their email (which can open a new tab
 * or drop the address) or reset a password. Saved on this device only, and
 * dropped after seven days, the time a personal invite link lasts.
 *
 * There are two kinds of link: a personal one (/invite/…, for one person) and
 * the event's shared one (/join/…, for everybody; `shared: true`).
 */
const STORAGE_KEY = 'eventsplit.pendingInvite'
const KEEP_MS = 7 * 24 * 60 * 60 * 1000

// Both kinds of token are 32 random bytes, base64url-encoded (43 characters).
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/
const LINK_RE = /\/(invite|join)\/([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/

export function isInviteToken(value) {
  return typeof value === 'string' && TOKEN_RE.test(value)
}

/** The page that opens a link: { token, shared } → "/invite/…" or "/join/…". */
export const invitePath = ({ token, shared }) => `/${shared ? 'join' : 'invite'}/${token}`

/** The link in a pasted address, or in a whole message that contains one: { token, shared }. Null if there is none. */
export function inviteLinkFrom(text) {
  const value = String(text ?? '').trim()
  if (isInviteToken(value)) return { token: value, shared: false }
  const found = value.match(LINK_RE)
  return found ? { token: found[2], shared: found[1] === 'join' } : null
}

export function rememberInvite(token, { shared = false } = {}) {
  if (!isInviteToken(token)) return
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ token, savedAt: Date.now(), ...(shared ? { shared: true } : {}) }),
    )
  } catch {
    // Private mode or full storage: the address still carries the invitation.
  }
}

/** The invitation waiting to be answered, as { token, shared }, or null. */
export function pendingInviteLink() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (!isInviteToken(saved?.token)) return null
    const age = Date.now() - saved.savedAt
    return age >= 0 && age < KEEP_MS ? { token: saved.token, shared: saved.shared === true } : null
  } catch {
    return null
  }
}

/** Just its token, or null. */
export const pendingInvite = () => pendingInviteLink()?.token ?? null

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
  const link = pendingInviteLink()
  return safeRedirectPath(redirect, link ? invitePath(link) : undefined)
}
