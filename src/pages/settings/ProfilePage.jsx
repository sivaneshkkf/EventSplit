import { KeyRound, UserRound } from 'lucide-react'
import { Avatar } from '@/components/common/Avatar'
import { Card, CardHeader } from '@/components/common/Card'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { PageHeader } from '@/components/layout/PageHeader'
import { NewPasswordForm } from '@/features/authentication/NewPasswordForm'
import { ProfileForm } from '@/features/authentication/ProfileForm'
import { useAuth } from '@/hooks/useAuth'
import { usePageTitle } from '@/hooks/usePageTitle'
import { displayNameFor, useProfile } from '@/hooks/useProfile'

export default function ProfilePage() {
  usePageTitle('Profile')
  const { user } = useAuth()
  const profile = useProfile()
  const name = displayNameFor(profile.data, user)

  return (
    <div className="space-y-6">
      <PageHeader title="Profile" description="Your personal details and password." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader icon={UserRound} title="Personal details" />
          {profile.isPending ? (
            <SkeletonBlock lines={4} label="Loading profile" />
          ) : profile.isError ? (
            <ErrorMessage
              title="Couldn't load your profile"
              error={profile.error}
              onRetry={() => profile.refetch()}
              retrying={profile.isFetching}
            />
          ) : !profile.data ? (
            <ErrorMessage
              title="Profile not found"
              message="Your account has no profile row yet. Apply the migrations, then run the backfill in the README."
            />
          ) : (
            <>
              <div className="mb-6 flex items-center gap-3">
                <Avatar name={name} src={profile.data.avatar_url} size="lg" />
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{name}</p>
                  <p className="truncate text-sm text-ink-muted">{profile.data.email}</p>
                </div>
              </div>
              <ProfileForm profile={profile.data} />
            </>
          )}
        </Card>

        <Card>
          <CardHeader icon={KeyRound} title="Change password" />
          <NewPasswordForm />
        </Card>
      </div>
    </div>
  )
}
