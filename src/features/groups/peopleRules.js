import { memberKeys, memberSchema } from '@/validations/member.schemas'

/**
 * Reusable people: saved members, groups, and the lists of people being added
 * to an event or a group. Pure functions, so they are easy to test. The
 * database applies the same rules (migration 20261223100000_member_groups.sql).
 *
 * A person: { id, displayName, phone, email, notes, profileId, avatarUrl,
 * source, save, … }. `profileId` is their saved member, if they have one.
 */

/** At most this many people in one go, like the server. */
export const PEOPLE_AT_ONCE = 200

/** `?group=` for everyone you've saved, instead of one group. */
export const ALL_MEMBERS = 'all'
export const groupPath = (id) => `/?tab=groups&group=${id}`

const byName = (a, b) => a.displayName.localeCompare(b.displayName, 'en', { sensitivity: 'base' })

/** The service's rows with photo links → people and groups, ready to show. */
export function buildDirectory(data, urls = {}) {
  const people = (data?.profiles ?? [])
    .map((row) => ({
      id: row.id,
      profileId: row.id,
      displayName: row.full_name,
      phone: row.phone ?? '',
      email: row.email ?? '',
      notes: row.notes ?? '',
      avatarPath: row.avatar_path ?? null,
      avatarUrl: urls[row.avatar_path] ?? null,
      groupNames: [],
    }))
    .sort(byName)
  const byId = new Map(people.map((person) => [person.profileId, person]))
  const groups = (data?.groups ?? [])
    .map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description ?? '',
      icon: row.icon,
      coverPath: row.cover_image ?? null,
      coverUrl: urls[row.cover_image] ?? null,
      members: (row.memberIds ?? [])
        .map((id) => byId.get(id))
        .filter(Boolean)
        .sort(byName),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
  for (const group of groups) for (const person of group.members) person.groupNames.push(group.name)
  return { people, groups }
}

/** One line under a name: the phone, or the email when there's no phone. */
export const contactLine = (person) => person.phone || person.email || ''

export function matchesPerson(person, q) {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  const digits = needle.replace(/\D/g, '')
  return (
    [person.displayName, person.email, person.phone].filter(Boolean).some((v) => v.toLowerCase().includes(needle)) ||
    (digits.length > 3 && (person.phone ?? '').replace(/\D/g, '').includes(digits))
  )
}

/** Groups whose name matches, or that have a matching member (then only those members show). */
export function searchGroups(groups, q) {
  if (!q.trim()) return groups
  const needle = q.trim().toLowerCase()
  return groups
    .map((group) =>
      group.name.toLowerCase().includes(needle)
        ? group
        : { ...group, matching: group.members.filter((person) => matchesPerson(person, q)) },
    )
    .filter((group) => !group.matching || group.matching.length > 0)
}

/** People in the event → people for the picker. Names, contact details and who is a child; no role, status or money. */
export function peopleFromRoster(roster, { eventName, exceptUserId } = {}) {
  return (roster ?? [])
    .filter((m) => (m.status === 'invited' || m.status === 'active') && !(exceptUserId && m.user_id === exceptUserId))
    .map((m) => ({
      id: m.id,
      profileId: m.member_profile_id ?? null,
      displayName: m.display_name,
      phone: m.phone ?? '',
      email: m.email ?? '',
      source: eventName,
      ...(m.is_child ? { isChild: true } : {}),
    }))
    .sort(byName)
}

/**
 * Why two people are surely the same: the same saved member, email or phone
 * number. null when they aren't, or when only the name matches.
 */
export function sameReason(a, b) {
  if (a.profileId && a.profileId === b.profileId) return 'saved'
  const x = memberKeys(a)
  const y = memberKeys(b)
  if (x.email && x.email === y.email) return 'email'
  if (x.phone && x.phone === y.phone) return 'phone'
  return null
}

const sameName = (a, b) => memberKeys(a).name === memberKeys(b).name

/** Ties someone typed or copied to the saved member with their email or phone. */
function linkSaved(person, saved) {
  if (person.profileId) return person
  const { email, phone } = memberKeys(person)
  const byEmail = email ? saved.find((other) => memberKeys(other).email === email) : undefined
  const byPhone = phone ? saved.find((other) => memberKeys(other).phone === phone) : undefined
  if (byEmail && byPhone && byEmail.profileId !== byPhone.profileId) return { ...person, clash: [byEmail, byPhone] }
  const match = byEmail ?? byPhone
  if (!match) return person
  return { ...person, profileId: match.profileId, avatarUrl: match.avatarUrl, savedAs: match.displayName }
}

/**
 * Goes through people the way the server will, one after another:
 *  - someone surely already there (or twice in the list) is left out: `skipped`;
 *  - someone who only shares a name is kept with an `issue` for the user to settle:
 *    'name'  (events) another participant has this name: rename, or it's the same person;
 *    'saved' (saving someone new) a saved member has this name: them, or someone else;
 *    'clash' (groups) the email is one saved member's and the phone another's.
 *
 * target: 'event' or 'group'. taken: who is already there. saved: the user's saved members.
 */
export function reviewPeople(incoming, { target = 'event', taken = [], saved = [] } = {}) {
  const present = [...taken]
  const people = []
  const skipped = []
  for (const raw of incoming) {
    const person = linkSaved(raw, saved)
    const same = present.find((other) => sameReason(person, other))
    if (same) {
      skipped.push({ person, other: same, reason: sameReason(person, same), wasThere: taken.includes(same) })
      continue
    }
    const savedToo = target === 'group' || person.save
    let issue = null
    if (person.clash && target === 'group') {
      issue = { kind: 'clash', others: person.clash }
    } else if (target === 'event' && present.some((other) => sameName(person, other))) {
      issue = { kind: 'name', other: present.find((other) => sameName(person, other)) }
    } else if (savedToo && !person.profileId && !person.isNew) {
      const others = saved.filter((other) => sameName(person, other))
      if (others.length) issue = { kind: 'saved', others }
    }
    if (target === 'event' && !issue && !person.displayName.trim()) issue = { kind: 'blank' }
    people.push({ ...person, issue })
    present.push(person)
  }
  return { people, skipped, unresolved: people.filter((person) => person.issue).length }
}

/** "same phone number as Arun" etc., for people left out. */
export function skippedText({ other, reason, wasThere }) {
  const who = other.isSelf ? 'you' : other.displayName
  if (reason === 'saved') return wasThere ? 'Already added' : 'Picked twice'
  const what = reason === 'email' ? 'Same email' : 'Same phone number'
  return `${what} as ${who}${wasThere ? '' : ', who is in this list'}`
}

/**
 * "Several people": one per line, "Name" or "Name, mobile". Blank lines are
 * skipped. Checks the fields only; duplicates are for reviewPeople (or
 * parsePeopleList). `lines` are the line numbers, problems "Line n: message".
 */
export function parsePeopleLines(text) {
  const rows = (text ?? '')
    .split(/\r?\n/)
    .map((line, index) => ({ line: line.trim(), number: index + 1 }))
    .filter((row) => row.line)
  const people = rows.map(({ line, number }) => {
    const [name, ...rest] = line.split(',')
    return {
      id: `line-${number}`,
      displayName: name.trim(),
      phone: rest.join(',').trim(),
      email: '',
      role: 'participant',
      notes: '',
    }
  })
  const problems = []
  if (people.length > PEOPLE_AT_ONCE) problems.push(`Add at most ${PEOPLE_AT_ONCE} people at a time.`)
  people.forEach((person, i) => {
    const parsed = memberSchema.safeParse(person)
    if (!parsed.success) problems.push(`Line ${rows[i].number}: ${parsed.error.issues[0].message}`)
  })
  return { people, lines: rows.map((row) => row.number), problems }
}

/** A person → the shape add_event_members and create_event_with_members expect. Roles never come along. */
export function toParticipantPayload(person) {
  return {
    display_name: person.displayName.trim(),
    phone: person.phone?.trim() || null,
    email: person.email?.trim() || null,
    role: 'participant',
    ...(person.profileId ? { member_profile_id: person.profileId } : {}),
    ...(person.save ? { save: true } : {}),
    ...(person.isChild ? { is_child: true } : {}),
  }
}

/** A person → the shape create_member_group and add_group_members expect. */
export function toGroupMemberPayload(person) {
  return {
    full_name: person.displayName.trim(),
    phone: person.phone?.trim() || null,
    email: person.email?.trim() || null,
    notes: person.notes?.trim() || null,
    avatar_path: person.avatarPath || null,
    ...(person.profileId ? { member_profile_id: person.profileId } : {}),
  }
}

export function countLabel(n, word = 'member') {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}
