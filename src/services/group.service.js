import { MEMBER_IMAGE_BUCKET } from '@/config/constants'
import { toGroupMemberPayload } from '@/features/groups/peopleRules'
import { validateCoverFile } from './event.service'
import { requireSupabase } from './supabase'

/**
 * Saved members and groups (migration 20261223100000_member_groups.sql).
 * Reads go through RLS (only the owner's rows); every change goes through an
 * RPC that checks the owner on the server. Photos and covers are in a private
 * bucket, in the owner's own folder.
 */

const IMAGE_URL_TTL_SECONDS = 60 * 60

async function callRpc(name, args) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data
}

/** Everyone you've saved, and your groups with who is in them. */
export async function getDirectory() {
  const supabase = requireSupabase()
  const [profiles, groups] = await Promise.all([
    supabase.from('member_profiles').select('id, full_name, phone, email, avatar_path, notes'),
    supabase
      .from('member_groups')
      .select('id, name, description, icon, cover_image, created_at, members:member_group_members(member_profile_id)'),
  ])
  if (profiles.error) throw profiles.error
  if (groups.error) throw groups.error
  return {
    profiles: profiles.data ?? [],
    groups: (groups.data ?? []).map(({ members, ...group }) => ({
      ...group,
      memberIds: (members ?? []).map((row) => row.member_profile_id),
    })),
  }
}

/** Short-lived signed URLs for member photos and group covers: { [path]: url }. */
export async function getMemberImageUrls(paths) {
  const unique = [...new Set(paths.filter(Boolean))]
  if (!unique.length) return {}
  const supabase = requireSupabase()
  const { data, error } = await supabase.storage
    .from(MEMBER_IMAGE_BUCKET)
    .createSignedUrls(unique, IMAGE_URL_TTL_SECONDS)
  if (error) throw error
  return Object.fromEntries((data ?? []).filter((item) => item.signedUrl).map((item) => [item.path, item.signedUrl]))
}

async function uploadImage(ownerId, file) {
  const message = validateCoverFile(file)
  if (message) throw new Error(message)
  const supabase = requireSupabase()
  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type]
  const path = `${ownerId}/${crypto.randomUUID()}.${extension}`
  const { error } = await supabase.storage
    .from(MEMBER_IMAGE_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false })
  if (error) throw error
  return path
}

/** Best effort: a file left behind is private and harmless, so a failed clean-up is logged, not shown. */
async function removeImages(paths) {
  const list = paths.filter(Boolean)
  if (!list.length) return
  const { error } = await requireSupabase().storage.from(MEMBER_IMAGE_BUCKET).remove(list)
  if (error) console.warn('Could not remove an old picture', error)
}

/** Uploads pictures, runs `save` with their paths, and takes them back if saving fails. */
async function withUploads(ownerId, files, save) {
  const uploaded = []
  try {
    for (const file of files) uploaded.push(file ? await uploadImage(ownerId, file) : null)
    return await save(uploaded)
  } catch (error) {
    await removeImages(uploaded).catch(() => {})
    throw error
  }
}

/** New photos are uploaded first; each person then carries the path of theirs. */
function peoplePayload(people, photoPaths) {
  return people.map((person, i) => toGroupMemberPayload({ ...person, avatarPath: photoPaths[i] ?? person.avatarPath }))
}

/**
 * Creates a group with its members, all or nothing. `requestId` is generated
 * once per form, so a retried submit returns the group it already created.
 */
export function createGroup(ownerId, { name, description, icon, coverFile, people = [], requestId }) {
  return withUploads(ownerId, [coverFile, ...people.map((p) => p.photoFile)], async ([cover, ...photos]) => {
    const data = await callRpc('create_member_group', {
      p_name: name.trim(),
      p_description: description?.trim() || null,
      p_icon: icon,
      p_cover_image: cover,
      p_members: peoplePayload(people, photos),
      p_request_id: requestId,
    })
    return data.group
  })
}

export async function updateGroup(ownerId, group, { name, description, icon, coverFile, coverRemoved }) {
  const saved = await withUploads(ownerId, [coverFile], ([cover]) =>
    callRpc('update_member_group', {
      p_group_id: group.id,
      p_name: name.trim(),
      p_description: description?.trim() || null,
      p_icon: icon,
      p_cover_image: cover ?? (coverRemoved ? null : group.coverPath),
    }),
  )
  if (group.coverPath && (coverFile || coverRemoved)) await removeImages([group.coverPath])
  return saved
}

/** Removes the group and its list only. The people stay saved, and events don't change. */
export async function deleteGroup(group) {
  await callRpc('delete_member_group', { p_group_id: group.id })
  await removeImages([group.coverPath])
}

/** Saved people and new ones, all or nothing. Returns [{ member_profile_id, full_name, added, created }]. */
export async function addGroupMembers(ownerId, groupId, people) {
  return withUploads(
    ownerId,
    people.map((p) => p.photoFile),
    (photos) => callRpc('add_group_members', { p_group_id: groupId, p_members: peoplePayload(people, photos) }),
  )
}

export const removeGroupMember = (groupId, profileId) =>
  callRpc('remove_group_members', { p_group_id: groupId, p_member_profile_ids: [profileId] })

/** Changes the saved details. Events they're already in keep their own copy. */
export async function updateSavedMember(
  ownerId,
  person,
  { displayName, phone, email, notes, photoFile, photoRemoved },
) {
  const saved = await withUploads(ownerId, [photoFile], ([photo]) =>
    callRpc('update_member_profile', {
      p_member_profile_id: person.profileId,
      p_full_name: displayName.trim(),
      p_phone: phone?.trim() || null,
      p_email: email?.trim() || null,
      p_notes: notes?.trim() || null,
      p_avatar_path: photo ?? (photoRemoved ? null : person.avatarPath),
    }),
  )
  if (person.avatarPath && (photoFile || photoRemoved)) await removeImages([person.avatarPath])
  return saved
}

/** Removes them from your saved members and every group. Events they're in keep them. */
export async function deleteSavedMember(person) {
  await callRpc('delete_member_profile', { p_member_profile_id: person.profileId })
  await removeImages([person.avatarPath])
}
