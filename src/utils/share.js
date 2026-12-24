/**
 * Sharing invite links and reading contacts, with feature detection. Every
 * browser API here is optional; the UI always offers a fallback (copy the
 * link, enter people by hand).
 */

/** The public invite URL for a token, on whatever origin the app runs on. */
export function inviteUrl(token, origin = window.location.origin) {
  return `${origin}/invite/${token}`
}

export function inviteMessage(eventName, url) {
  return `You're invited to “${eventName}” on EventSplit. Join here to track and split our expenses: ${url}`
}

/** The address of an event's shared link, for everybody. */
export function joinUrl(token, origin = window.location.origin) {
  return `${origin}/join/${token}`
}

export function joinMessage(eventName, url) {
  return `Join “${eventName}” on EventSplit to see our shared expenses. Open this link, sign in and choose your name: ${url}`
}

/** A wa.me link that opens WhatsApp with the message ready to send. */
export function whatsappUrl(text) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

export function canWebShare() {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function'
}

/** Opens the system share sheet. Resolves false if the user closed it. */
export async function webShare({ title, text, url }) {
  try {
    await navigator.share({ title, text, url })
    return true
  } catch (error) {
    if (error?.name === 'AbortError') return false
    throw error
  }
}

export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  throw new Error("Copying isn't available here. Select the link and copy it yourself.")
}

/**
 * The Contact Picker API (Chrome on Android, over HTTPS). Desktop browsers
 * and iOS Safari don't have it, so the UI hides the option there.
 */
export function canPickContacts() {
  return (
    typeof navigator !== 'undefined' &&
    'contacts' in navigator &&
    typeof navigator.contacts?.select === 'function' &&
    typeof window !== 'undefined' &&
    'ContactsManager' in window
  )
}

/** Normalises one picked phone number to the format the database accepts. */
export function cleanPhone(raw) {
  if (!raw) return ''
  const trimmed = String(raw).trim()
  const plus = trimmed.startsWith('+') ? '+' : ''
  const digits = trimmed.replace(/[^0-9]/g, '')
  return digits ? `${plus}${digits}`.slice(0, 20) : ''
}

/**
 * Turns Contact Picker results into editable rows. Only the contacts the
 * user explicitly picked are read; nothing is uploaded until they review
 * the rows and save (spec §5.4).
 */
export function contactsToRows(contacts) {
  return (contacts ?? [])
    .map((contact) => ({
      displayName: (contact.name?.find((n) => n?.trim()) ?? '').trim().slice(0, 80),
      phone: cleanPhone(contact.tel?.find(Boolean)),
      email: (contact.email?.find(Boolean) ?? '').trim(),
      role: 'participant',
    }))
    .filter((row) => row.displayName || row.phone || row.email)
}

/** Opens the picker. Resolves [] if the user cancels. */
export async function pickContacts() {
  const properties = ['name', 'tel', 'email']
  const supported = (await navigator.contacts.getProperties?.()) ?? properties
  const contacts = await navigator.contacts.select(
    properties.filter((p) => supported.includes(p)),
    { multiple: true },
  )
  return contactsToRows(contacts)
}
