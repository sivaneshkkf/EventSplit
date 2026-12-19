import { MailCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { resendVerificationEmail } from '@/services/auth.service'
import { getErrorMessage } from '@/utils/errors'

const COOLDOWN_SECONDS = 60

/** Re-sends the sign-up confirmation email, with a cooldown against repeat clicks. */
export function ResendVerificationButton({ email, redirectPath, className }) {
  const [pending, setPending] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return undefined
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  async function resend() {
    setPending(true)
    try {
      await resendVerificationEmail({ email, redirectPath })
      toast.success('Verification email sent. Check your inbox.')
      setCooldown(COOLDOWN_SECONDS)
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <Button
      variant="secondary"
      icon={MailCheck}
      loading={pending}
      disabled={!email || cooldown > 0}
      onClick={resend}
      className={className}
    >
      {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend verification email'}
    </Button>
  )
}
