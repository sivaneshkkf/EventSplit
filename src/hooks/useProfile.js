import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getMyPreferences, getMyProfile, updateMyPreferences, updateMyProfile } from '@/services/profile.service'
import { useAuth } from './useAuth'
import { queryKeys } from './queryKeys'

export function useProfile() {
  const { user } = useAuth()
  return useQuery({
    queryKey: queryKeys.profile(user?.id),
    queryFn: () => getMyProfile(user.id),
    enabled: Boolean(user?.id),
  })
}

export function useUpdateProfile() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values) => updateMyProfile(user.id, values),
    onSuccess: (profile) => {
      queryClient.setQueryData(queryKeys.profile(user.id), profile)
    },
  })
}

/** Best display name: profile, then sign-up metadata, then email. */
export function displayNameFor(profile, user) {
  return profile?.full_name || user?.user_metadata?.full_name || user?.email || 'You'
}

/** Default currency and notification preferences (Settings). */
export function usePreferences() {
  const { user } = useAuth()
  return useQuery({
    queryKey: queryKeys.preferences(user?.id),
    queryFn: () => getMyPreferences(user.id),
    enabled: Boolean(user?.id),
  })
}

export function useUpdatePreferences() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values) => updateMyPreferences(user.id, values),
    onSuccess: (preferences) => queryClient.setQueryData(queryKeys.preferences(user.id), preferences),
  })
}
