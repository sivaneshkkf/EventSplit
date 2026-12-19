const DEFAULT_PATH = '/'

/**
 * Returns a same-origin path that is safe to navigate to after sign-in.
 * Rejects absolute URLs, protocol-relative URLs ("//evil.com"), backslash
 * tricks and auth pages (which would loop back to the form).
 */
export function safeRedirectPath(value, fallback = DEFAULT_PATH) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 512) return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback
  if ([...value].some((char) => char.charCodeAt(0) < 32)) return fallback

  const pathname = value.split(/[?#]/)[0]
  const authPages = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email']
  if (authPages.includes(pathname)) return fallback

  return value
}

/** Builds "/login?redirect=<path>" for the given location. */
export function loginPathFor(location) {
  const target = `${location.pathname}${location.search ?? ''}${location.hash ?? ''}`
  if (!target || target === '/' || target === DEFAULT_PATH) return '/login'
  return `/login?redirect=${encodeURIComponent(target)}`
}
