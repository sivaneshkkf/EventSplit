import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/context/AuthContext'
import { useAuth } from '@/hooks/useAuth'
import { onAuthStateChange, signOut } from '@/services/auth.service'

// Pretend Supabase is configured so the provider subscribes to auth events.
vi.mock('@/services/supabase', () => ({ isSupabaseConfigured: true }))
vi.mock('@/services/auth.service', () => ({
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
}))

let emit
const unsubscribe = vi.fn()

beforeEach(() => {
  unsubscribe.mockReset()
  vi.mocked(signOut).mockReset()
  vi.mocked(onAuthStateChange).mockImplementation((callback) => {
    emit = callback
    return unsubscribe
  })
})

function Probe() {
  const auth = useAuth()
  return (
    <p>
      {auth.status}|{auth.user?.id ?? 'none'}|{auth.recovery ? 'recovery' : 'normal'}
    </p>
  )
}

function renderProvider(queryClient = new QueryClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>,
  )
}

const session = (id) => ({ user: { id } })

describe('AuthProvider', () => {
  it('starts loading, then follows the restored session', () => {
    renderProvider()
    expect(screen.getByText('loading|none|normal')).toBeInTheDocument()
    act(() => emit('INITIAL_SESSION', null))
    expect(screen.getByText('unauthenticated|none|normal')).toBeInTheDocument()
    act(() => emit('SIGNED_IN', session('u1')))
    expect(screen.getByText('authenticated|u1|normal')).toBeInTheDocument()
  })

  it('flags a password-recovery session until sign-out', () => {
    renderProvider()
    act(() => emit('PASSWORD_RECOVERY', session('u1')))
    expect(screen.getByText('authenticated|u1|recovery')).toBeInTheDocument()
    act(() => emit('TOKEN_REFRESHED', session('u1')))
    expect(screen.getByText('authenticated|u1|recovery')).toBeInTheDocument()
    act(() => emit('SIGNED_OUT', null))
    expect(screen.getByText('unauthenticated|none|normal')).toBeInTheDocument()
  })

  it('clears cached server data when the user changes or signs out', () => {
    const queryClient = new QueryClient()
    const clear = vi.spyOn(queryClient, 'clear')
    renderProvider(queryClient)
    act(() => emit('INITIAL_SESSION', session('u1')))
    act(() => emit('TOKEN_REFRESHED', session('u1')))
    expect(clear).not.toHaveBeenCalled()
    act(() => emit('SIGNED_OUT', null))
    expect(clear).toHaveBeenCalledOnce()
  })

  it('unsubscribes on unmount', () => {
    const { unmount } = renderProvider()
    unmount()
    expect(unsubscribe).toHaveBeenCalledOnce()
  })
})
