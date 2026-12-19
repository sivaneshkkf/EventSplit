import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { getErrorMessage } from '@/utils/errors'
import { useAuth } from './useAuth'

/** Signs out, then goes to /login. Errors surface as a toast. */
export function useSignOut() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [pending, setPending] = useState(false)

  async function run() {
    if (pending) return
    setPending(true)
    try {
      await signOut()
      navigate('/login', { replace: true })
      toast.success('You have been signed out.')
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return { signOut: run, pending }
}
