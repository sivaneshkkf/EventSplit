import { createClient } from '@supabase/supabase-js'

/**
 * The one Supabase client for the browser.
 *
 * Only the project URL and the anon/publishable key are read here. The
 * service-role key must never be exposed to the frontend (spec §12.2, §21).
 *
 * Unlike the spec's example, a missing configuration does not throw at import
 * time: the app still renders, and the auth screens explain how to set
 * `.env.local` up. Every service goes through `requireSupabase()`, which does
 * throw a clear error if the client is not configured.
 */

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

function looksConfigured(url, key) {
  if (!url || !key) return false
  if (url.includes('your-project-ref') || key.startsWith('your-')) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
  } catch {
    return false
  }
}

export const isSupabaseConfigured = looksConfigured(supabaseUrl, supabaseAnonKey)

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

export class SupabaseConfigError extends Error {
  constructor() {
    super(
      'Supabase is not configured. Copy .env.example to .env.local, set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then restart the dev server.',
    )
    this.name = 'SupabaseConfigError'
    this.code = 'SUPABASE_NOT_CONFIGURED'
  }
}

/** Returns the client, or throws SupabaseConfigError when it is not configured. */
export function requireSupabase() {
  if (!supabase) throw new SupabaseConfigError()
  return supabase
}
