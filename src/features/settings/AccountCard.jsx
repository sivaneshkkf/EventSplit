import { LogOut, UserRound } from 'lucide-react'
import { Avatar } from '@/components/common/Avatar'
import { Button, ButtonLink } from '@/components/common/Button'
import { Card } from '@/components/common/Card'
import { useAuth } from '@/hooks/useAuth'
import { displayNameFor, useProfile } from '@/hooks/useProfile'
import { useSignOut } from '@/hooks/useSignOut'

/** Who is signed in, with the way to the profile page and sign out. */
export function AccountCard() {
  const { user } = useAuth()
  const { data: profile } = useProfile()
  const { signOut, pending } = useSignOut()
  const name = displayNameFor(profile, user)

  return (
    <Card aria-label="Account" className="flex flex-col gap-4 @[34rem]:flex-row @[34rem]:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar name={name} src={profile?.avatar_url} size="lg" />
        <div className="min-w-0">
          <p className="truncate font-bold text-ink">{name}</p>
          {user?.email && <p className="truncate text-sm text-ink-muted">{user.email}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <ButtonLink to="/profile" variant="secondary" icon={UserRound} className="flex-auto whitespace-nowrap">
          Profile and password
        </ButtonLink>
        <Button variant="secondary" icon={LogOut} onClick={signOut} loading={pending} className="flex-auto text-pay!">
          Sign out
        </Button>
      </div>
    </Card>
  )
}
