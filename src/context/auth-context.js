import { createContext } from 'react'

/**
 * Auth state shared by the whole app.
 * status: 'loading' | 'authenticated' | 'unauthenticated' | 'unconfigured'
 * recovery: true while the user is in a password-recovery session.
 */
export const AuthContext = createContext(null)
