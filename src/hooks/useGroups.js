import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { buildDirectory } from '@/features/groups/peopleRules'
import {
  addGroupMembers,
  createGroup,
  deleteGroup,
  deleteSavedMember,
  getDirectory,
  getMemberImageUrls,
  removeGroupMember,
  updateGroup,
  updateSavedMember,
} from '@/services/group.service'
import { queryKeys } from './queryKeys'
import { useAuth } from './useAuth'

/** Signed picture URLs last an hour; refresh them well before that. */
const IMAGE_URL_STALE_MS = 45 * 60 * 1000

/**
 * The signed-in user's saved members and groups: the query, plus
 * `directory` = { people, groups } with photo and cover links filled in.
 */
export function useDirectory() {
  const { user } = useAuth()
  const query = useQuery({
    queryKey: queryKeys.directory(user?.id),
    queryFn: getDirectory,
    enabled: Boolean(user?.id),
  })
  const { data } = query
  const paths = useMemo(
    () =>
      [...(data?.profiles ?? []).map((p) => p.avatar_path), ...(data?.groups ?? []).map((g) => g.cover_image)].filter(
        Boolean,
      ),
    [data],
  )
  const images = useQuery({
    queryKey: queryKeys.memberImages(paths),
    queryFn: () => getMemberImageUrls(paths),
    enabled: paths.length > 0,
    staleTime: IMAGE_URL_STALE_MS,
  })
  const directory = useMemo(() => buildDirectory(data, images.data), [data, images.data])
  return { query, directory }
}

function useDirectoryMutation(mutationFn) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (variables) => mutationFn(user.id, variables),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.directory(user.id) }),
  })
}

export const useCreateGroup = () => useDirectoryMutation((userId, values) => createGroup(userId, values))
export const useUpdateGroup = () =>
  useDirectoryMutation((userId, { group, values }) => updateGroup(userId, group, values))
export const useDeleteGroup = () => useDirectoryMutation((_, group) => deleteGroup(group))
export const useAddGroupMembers = () =>
  useDirectoryMutation((userId, { groupId, people }) => addGroupMembers(userId, groupId, people))
export const useRemoveGroupMember = () =>
  useDirectoryMutation((_, { groupId, profileId }) => removeGroupMember(groupId, profileId))
export const useUpdateSavedMember = () =>
  useDirectoryMutation((userId, { person, values }) => updateSavedMember(userId, person, values))
export const useDeleteSavedMember = () => useDirectoryMutation((_, person) => deleteSavedMember(person))
