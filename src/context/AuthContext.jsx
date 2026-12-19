import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState } from 'react'
import * as authService from '@/services/auth.service'
import { isSupabaseConfigured } from '@/services/supabase'
import { AuthContext } from './auth-context'

const INITIAL_STATE = {
  status: isSupabaseConfigured ? 'loading' : 'unconfigured',
  session: null,
  recovery: false,
}

/**
 * Tracks the Supabase session. The user's identity always comes from the
 * verified Supabase session, never from app state the user can edit
 * (spec §4.4). Cached server data is cleared whenever the user changes, so
 * one account never sees another account's cached rows.
 */
export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const [state, setState] = useState(INITIAL_STATE)

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined
    let currentUserId = null

    // Keep this callback synchronous and free of other Supabase calls:
    // supabase-js warns that awaiting inside it can deadlock.
    return authService.onAuthStateChange((event, session) => {
      const nextUserId = session?.user?.id ?? null
      if (currentUserId !== null && nextUserId !== currentUserId) queryClient.clear()
      currentUserId = nextUserId

      setState((previous) => ({
        status: session ? 'authenticated' : 'unauthenticated',
        session,
        recovery: event === 'PASSWORD_RECOVERY' ? true : session ? previous.recovery : false,
      }))
    })
  }, [queryClient])

  const signOut = useCallback(async () => {
    await authService.signOut()
  }, [])

  const endRecovery = useCallback(() => {
    setState((previous) => ({ ...previous, recovery: false }))
  }, [])

  const value = useMemo(
    () => ({
      ...state,
      user: state.session?.user ?? null,
      isConfigured: isSupabaseConfigured,
      signOut,
      endRecovery,
    }),
    [state, signOut, endRecovery],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
