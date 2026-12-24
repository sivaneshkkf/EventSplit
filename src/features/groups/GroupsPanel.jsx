import { ArrowRight, Plus, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { Skeleton } from '@/components/feedback/Skeleton'
import { SearchField } from '@/components/forms/SearchField'
import { ConfirmDialog } from '@/components/modals/ConfirmDialog'
import {
  useAddGroupMembers,
  useDeleteGroup,
  useDeleteSavedMember,
  useDirectory,
  useRemoveGroupMember,
} from '@/hooks/useGroups'
import { getErrorMessage } from '@/utils/errors'
import { AvatarStack } from './AvatarStack'
import { EditMemberModal } from './EditMemberModal'
import { GroupCard } from './GroupCard'
import { GroupDetail } from './GroupDetail'
import { GroupFormModal } from './GroupFormModal'
import { ALL_MEMBERS, countLabel, groupPath, searchGroups } from './peopleRules'
import { PeoplePickerModal } from './picker/PeoplePickerModal'

/** What each confirmation says. Removing never touches an event, and says so. */
const CONFIRMS = {
  deleteGroup: ({ group }) => ({
    title: `Delete ${group.name}?`,
    message: `Its members stay in your saved members, and events they're in keep them with all their payments and expenses.`,
    confirmLabel: 'Delete group',
  }),
  removeMember: ({ group, person }) => ({
    title: `Remove ${person.displayName} from ${group.name}?`,
    message: `${person.displayName} stays in your saved members and in any event they're part of.`,
    confirmLabel: 'Remove',
  }),
  deleteMember: ({ person }) => ({
    title: `Delete ${person.displayName}?`,
    message: `They're removed from your saved members and every group. Events they're in keep them, with all their payments and expenses.`,
    confirmLabel: 'Delete member',
  }),
}

function GroupsSkeleton() {
  return (
    <div role="status" aria-live="polite" className="grid grid-cols-1 gap-4 @[34rem]:grid-cols-2 @[56rem]:grid-cols-3">
      <span className="sr-only">Loading groups</span>
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-56 w-full rounded-3xl" />
      ))}
    </div>
  )
}

function GroupList({ directory, onCreate, onGroup }) {
  const [q, setQ] = useState('')
  const { groups, people } = directory
  const shown = searchGroups(groups, q)

  if (groups.length === 0 && people.length === 0) {
    return (
      <EmptyState
        icon={UsersRound}
        title="No groups yet"
        description="Save the people you go out with as a group, like friends, family or the office. Then add them all to an event at once."
        action={
          <Button icon={Plus} onClick={onCreate}>
            Create Group
          </Button>
        }
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <SearchField
          value={q}
          onChange={setQ}
          label="Search groups"
          placeholder="Search groups or members…"
          className="min-w-52 flex-1 [&_input]:rounded-xl [&_input]:shadow-xs"
        />
        <Button icon={Plus} onClick={onCreate} className="grow @[30rem]:grow-0">
          Create Group
        </Button>
      </div>

      {people.length > 0 && !q.trim() && (
        <Link
          to={groupPath(ALL_MEMBERS)}
          className="group flex min-h-14 items-center gap-3 rounded-2xl border border-line bg-card px-4 py-2.5 shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-line-strong hover:shadow-sm"
        >
          <span className="min-w-0 flex-1 text-sm font-semibold text-ink">
            All members
            <span className="ml-2 font-normal text-ink-muted tabular-nums">{people.length} saved</span>
          </span>
          <AvatarStack people={people} max={3} />
          <ArrowRight
            className="size-4 shrink-0 text-ink-muted transition-transform duration-200 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
      )}

      {groups.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink-muted">
          No groups at the moment. Create one from your saved members.
        </p>
      ) : shown.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink-muted">No groups match “{q.trim()}”.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 @[34rem]:grid-cols-2 @[56rem]:grid-cols-3" aria-label="Groups">
          {shown.map((group, index) => (
            <GroupCard key={group.id} group={group} index={index} onAction={onGroup} />
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Groups tab: your groups as cards, and one group (or all saved members)
 * with its member cards. `groupId` comes from the URL, so the phone's Back
 * goes from a group to the list. onOpen(id) and onBack() change it.
 */
export function GroupsPanel({ groupId, onOpen, onBack }) {
  const { query, directory } = useDirectory()
  const [dialog, setDialog] = useState(null) // { kind: 'create' | 'edit' | 'add' | 'editMember' | a CONFIRMS key, groupId, person }
  const addMembers = useAddGroupMembers()
  const deleteGroup = useDeleteGroup()
  const removeMember = useRemoveGroupMember()
  const deleteMember = useDeleteSavedMember()

  const open = directory.groups.find((group) => group.id === groupId)
  // Looked up by id, so a dialog follows changes to its group.
  const dialogGroup = dialog?.groupId ? directory.groups.find((group) => group.id === dialog.groupId) : null
  const confirm = dialog && CONFIRMS[dialog.kind]
  const copy = confirm?.({ group: dialogGroup ?? { name: 'this group' }, person: dialog.person })
  const close = () => setDialog(null)

  function onGroup(action, group) {
    setDialog({ kind: action === 'delete' ? 'deleteGroup' : action, groupId: group.id })
  }

  function onMember(action, person) {
    const kind = { edit: 'editMember', remove: 'removeMember', delete: 'deleteMember' }[action]
    setDialog({ kind, person, groupId: open?.id })
  }

  function runConfirmed() {
    const { kind, person } = dialog
    const finish = (message, after) => ({
      onSuccess: () => {
        close()
        toast.success(message)
        after?.()
      },
      onError: (error) => {
        close()
        toast.error(getErrorMessage(error))
      },
    })
    if (kind === 'deleteGroup') {
      deleteGroup.mutate(
        dialogGroup,
        finish(`${dialogGroup.name} was deleted.`, groupId === dialogGroup.id ? onBack : undefined),
      )
    } else if (kind === 'removeMember') {
      removeMember.mutate(
        { groupId: dialogGroup.id, profileId: person.profileId },
        finish(`${person.displayName} was removed from ${dialogGroup.name}.`),
      )
    } else {
      deleteMember.mutate(person, finish(`${person.displayName} was deleted from your saved members.`))
    }
  }

  async function addToGroup(people) {
    try {
      const results = await addMembers.mutateAsync({ groupId: dialogGroup.id, people })
      const added = results.filter((row) => row.added)
      if (added.length === 0) toast.success('They were already in the group.')
      else {
        toast.success(
          added.length === 1
            ? `${added[0].full_name} was added to ${dialogGroup.name}.`
            : `${countLabel(added.length)} were added to ${dialogGroup.name}.`,
        )
      }
      return true
    } catch (error) {
      toast.error(getErrorMessage(error))
      return false
    }
  }

  let content
  if (query.isPending) content = <GroupsSkeleton />
  else if (query.isError && !query.data) {
    content = (
      <ErrorMessage
        title="Couldn't load your groups"
        error={query.error}
        onRetry={() => query.refetch()}
        retrying={query.isFetching}
      />
    )
  } else if (groupId === ALL_MEMBERS || open) {
    content = (
      <GroupDetail
        key={groupId}
        group={open}
        people={open ? open.members : directory.people}
        onBack={onBack}
        onGroup={onGroup}
        onMember={onMember}
      />
    )
  } else if (groupId && !query.isFetching) {
    content = (
      <EmptyState
        icon={UsersRound}
        title="That group isn't here"
        description="It may have been deleted."
        action={
          <Button variant="secondary" onClick={onBack}>
            All groups
          </Button>
        }
      />
    )
  } else if (groupId) content = <GroupsSkeleton />
  else content = <GroupList directory={directory} onCreate={() => setDialog({ kind: 'create' })} onGroup={onGroup} />

  return (
    <>
      {content}
      {dialog?.kind === 'create' && (
        <GroupFormModal groups={directory.groups} onClose={close} onCreated={(group) => onOpen(group.id)} />
      )}
      {dialog?.kind === 'edit' && dialogGroup && (
        <GroupFormModal group={dialogGroup} groups={directory.groups} onClose={close} />
      )}
      {dialog?.kind === 'add' && dialogGroup && (
        <PeoplePickerModal
          sources={['manual', 'saved', 'event']}
          target="group"
          title={`Add to ${dialogGroup.name}`}
          taken={dialogGroup.members}
          onConfirm={addToGroup}
          onClose={close}
        />
      )}
      {dialog?.kind === 'editMember' && (
        <EditMemberModal person={dialog.person} people={directory.people} onClose={close} />
      )}
      <ConfirmDialog
        open={Boolean(copy)}
        title={copy?.title}
        message={copy?.message}
        confirmLabel={copy?.confirmLabel}
        tone="danger"
        pending={deleteGroup.isPending || removeMember.isPending || deleteMember.isPending}
        onConfirm={runConfirmed}
        onCancel={close}
      />
    </>
  )
}
