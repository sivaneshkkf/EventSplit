import { Contact, LayoutList, Link2, Table2, UserPlus, Users, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { Skeleton } from '@/components/feedback/Skeleton'
import { FilterBar } from '@/components/forms/FilterBar'
import { SearchField } from '@/components/forms/SearchField'
import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { SwitchField } from '@/components/forms/SwitchField'
import { ConfirmDialog } from '@/components/modals/ConfirmDialog'
import { useEventMembership } from '@/context/eventMembershipContext'
import { ChildShares } from '@/features/expense-management/ChildShares'
import { LeftOutCard } from '@/features/expense-management/LeftOutCard'
import { peopleFromRoster } from '@/features/groups/peopleRules'
import { PeoplePickerModal } from '@/features/groups/picker/PeoplePickerModal'
import { JoinLinkModal } from '@/features/invitations/JoinLinkModal'
import { JoinRequestsCard } from '@/features/invitations/JoinRequestsCard'
import { AddParticipantModal } from '@/features/participant-management/AddParticipantModal'
import { ContactReviewModal } from '@/features/participant-management/ContactReviewModal'
import { InviteLinkModal } from '@/features/participant-management/InviteLinkModal'
import { EditParticipantModal } from '@/features/participant-management/EditParticipantModal'
import { MemberRow } from '@/features/participant-management/MemberRow'
import { MembersTable } from '@/features/participant-management/MembersTable'
import { ParticipantDetailModal } from '@/features/participant-management/ParticipantDetailModal'
import {
  canEditMember,
  canManageMembers,
  inviteNote,
  matchesMemberSearch,
  MEMBER_VIEW_KEY,
  MEMBER_VIEWS,
  splitRoster,
} from '@/features/participant-management/memberRules'
import { useCollection } from '@/hooks/useCollection'
import { useExpenses } from '@/hooks/useExpenses'
import { useJoinRequests } from '@/hooks/useJoinLink'
import {
  useAddMembers,
  useChangeMemberRole,
  useCreateInvitation,
  useLeaveEvent,
  useRemoveMember,
  useRevokeInvitation,
  useRoster,
  useTransferOwnership,
} from '@/hooks/useMembers'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useBalances } from '@/hooks/useSettlements'
import { balancesById } from '@/features/settlement-management/settlementRules'
import { memberRate } from '@/utils/childRates'
import { getErrorMessage } from '@/utils/errors'
import { canPickContacts, pickContacts } from '@/utils/share'

/** Actions that ask first, with their wording. */
const CONFIRMS = {
  remove: (m) => ({
    title: `Remove ${m.display_name}?`,
    message: `${m.display_name} will no longer be part of this event. Expenses they're already in stay as they are.`,
    confirmLabel: 'Remove',
    tone: 'danger',
  }),
  makeOrganizer: (m) => ({
    title: `Make ${m.display_name} the organizer?`,
    message: `${m.display_name} will own the event, with full control over its settings and roles. You'll become an admin. Only they can undo this.`,
    confirmLabel: 'Make organizer',
    tone: 'primary',
  }),
  leave: () => ({
    title: 'Leave this event?',
    message:
      "You'll lose access to it. Expenses you're already in stay as they are. To come back, ask for a new invite link.",
    confirmLabel: 'Leave event',
    tone: 'danger',
  }),
}

const VIEW_ICONS = { list: LayoutList, table: Table2 }
const VIEW_OPTIONS = MEMBER_VIEWS.map(({ value, label }) => {
  const Icon = VIEW_ICONS[value]
  return {
    value,
    label: (
      <span className="inline-flex items-center gap-1.5">
        <Icon className="size-4" aria-hidden="true" />
        {label}
      </span>
    ),
  }
})

/** A table unless this person chose the list; the choice is remembered on this device. */
function useMemberView() {
  const [view, setView] = useState(() => {
    try {
      return window.localStorage.getItem(MEMBER_VIEW_KEY) === 'list' ? 'list' : 'table'
    } catch {
      return 'table'
    }
  })
  function change(next) {
    setView(next)
    try {
      window.localStorage.setItem(MEMBER_VIEW_KEY, next)
    } catch {
      // Private mode: the choice lasts until the page is closed.
    }
  }
  return [view, change]
}

function RosterSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">Loading participants</span>
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-20 rounded-xl" />
      ))}
    </div>
  )
}

/**
 * Participants (mobile-first spec §6): a card per person with initials,
 * contact, collection status and total contributed, or the same as a table
 * (List / Table switch, remembered on this device); search, with former
 * members behind the Filters button; their detail view (contact, notes,
 * collection payments, personal expense payments). Shares and balances are on
 * the Split page only. For the organizer and admins: adding one or
 * several people (or from contacts, groups or another event), editing details, invite links (one
 * each, or one for everyone with requests to approve) and removing people (history stays); for the organizer, roles and handing over
 * the event.
 */
export default function ParticipantsPage() {
  const membership = useEventMembership()
  const { event } = membership
  usePageTitle(`Participants · ${event?.name ?? 'Event'}`)
  const navigate = useNavigate()
  const roster = useRoster(event.id)
  const balances = balancesById(useBalances(event.id).data)
  const collection = useCollection(event.id)
  const expenses = useExpenses(event.id)
  const contributions = new Map(
    collection.data?.settings?.enabled ? collection.data.members.map((m) => [m.memberId, m]) : [],
  )
  const defaultPaise = collection.data?.settings?.enabled ? collection.data.settings.defaultPaise : undefined
  const manager = canManageMembers(membership.role)
  const joinRequests = useJoinRequests(event.id, { enabled: manager })
  const open = !['cancelled', 'archived'].includes(event.status)

  const [query, setQuery] = useState('')
  const [showFormer, setShowFormer] = useState(false)
  const [view, setView] = useMemberView()
  // ?add=1 (the dashboard's "Add Participant") opens the add dialog straight away.
  const [params, setParams] = useSearchParams()
  const [addOpen, setAddOpen] = useState(() => manager && params.get('add') === '1')
  const [sharing, setSharing] = useState(false) // the link for everyone
  const [picking, setPicking] = useState(false) // from groups or another event
  const [contacts, setContacts] = useState(null)
  const [invite, setInvite] = useState(null) // { invitation, memberName }
  const [confirm, setConfirm] = useState(null) // { kind, member }
  const [viewing, setViewing] = useState(null) // member id
  const [editing, setEditing] = useState(null) // member id
  const [rateChanged, setRateChanged] = useState(null) // whose rate was just changed, for ChildShares

  const addMembers = useAddMembers(event.id)
  const createInvitation = useCreateInvitation(event.id)
  const revokeInvitation = useRevokeInvitation(event.id)
  const changeRole = useChangeMemberRole(event.id)
  const transfer = useTransferOwnership(event.id)
  const remove = useRemoveMember(event.id)
  const leave = useLeaveEvent(event.id)
  const confirmPending = transfer.isPending || remove.isPending || leave.isPending

  const fail = (error) => toast.error(getErrorMessage(error))

  async function openContacts() {
    try {
      const rows = await pickContacts()
      if (rows.length) setContacts(rows)
    } catch (error) {
      fail(error)
    }
  }

  async function addPicked(people) {
    try {
      const { members } = await addMembers.mutateAsync({ people })
      toast.success(
        members.length === 1 ? `${members[0].display_name} was added.` : `${members.length} people were added.`,
      )
      return true
    } catch (error) {
      fail(error)
      return false
    }
  }

  function onAction(kind, member) {
    switch (kind) {
      case 'view':
        setViewing(member.id)
        break
      case 'edit':
        setViewing(null)
        setEditing(member.id)
        break
      case 'invite':
        createInvitation.mutate(member.id, {
          onSuccess: (invitation) => setInvite({ invitation, memberName: member.display_name }),
          onError: fail,
        })
        break
      case 'revoke':
        revokeInvitation.mutate(member.invitation_id, {
          onSuccess: () => toast.success(`The invite link for ${member.display_name} no longer works.`),
          onError: fail,
        })
        break
      case 'makeAdmin':
      case 'makeParticipant': {
        const role = kind === 'makeAdmin' ? 'admin' : 'participant'
        changeRole.mutate(
          { memberId: member.id, role },
          {
            onSuccess: () =>
              toast.success(`${member.display_name} is now ${role === 'admin' ? 'an admin' : 'a participant'}.`),
            onError: fail,
          },
        )
        break
      }
      default:
        setConfirm({ kind, member })
    }
  }

  function runConfirmed() {
    const { kind, member } = confirm
    const done = (message) => () => {
      setConfirm(null)
      toast.success(message)
    }
    const onError = (error) => {
      setConfirm(null)
      fail(error)
    }
    if (kind === 'remove') remove.mutate(member.id, { onSuccess: done(`${member.display_name} was removed.`), onError })
    if (kind === 'makeOrganizer') {
      transfer.mutate(member.id, { onSuccess: done(`${member.display_name} is now the organizer.`), onError })
    }
    if (kind === 'leave') {
      leave.mutate(undefined, {
        onSuccess: () => {
          toast.success(`You left ${event.name}.`)
          Promise.resolve(navigate('/', { replace: true })).then(leave.forget)
        },
        onError,
      })
    }
  }

  const { current, former } = splitRoster(roster.data)
  const visibleCurrent = current.filter((m) => matchesMemberSearch(m, query))
  const visibleFormer = former.filter((m) => matchesMemberSearch(m, query))
  const joined = current.filter((m) => m.status === 'active').length
  const confirmCopy = confirm ? CONFIRMS[confirm.kind](confirm.member) : null
  const viewed = viewing ? roster.data?.find((m) => m.id === viewing) : null
  const edited = editing ? roster.data?.find((m) => m.id === editing) : null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {roster.data && (
            <p className="text-sm text-ink-muted">
              {current.length} in this event · {joined} joined with an account
            </p>
          )}
        </div>
        {manager && (
          <div className="flex flex-wrap gap-2">
            {canPickContacts() && (
              <Button variant="secondary" icon={Contact} onClick={openContacts}>
                From contacts
              </Button>
            )}
            {roster.data && (
              <Button variant="secondary" icon={UsersRound} onClick={() => setPicking(true)}>
                From groups or events
              </Button>
            )}
            {roster.data && open && (
              <Button variant="secondary" icon={Link2} onClick={() => setSharing(true)}>
                One link for all
              </Button>
            )}
            <Button icon={UserPlus} onClick={() => setAddOpen(true)}>
              Add participants
            </Button>
          </div>
        )}
      </div>

      {roster.isPending ? (
        <RosterSkeleton />
      ) : roster.isError ? (
        <ErrorMessage
          title="Couldn't load participants"
          error={roster.error}
          onRetry={() => roster.refetch()}
          retrying={roster.isFetching}
        />
      ) : (
        <>
          {manager && <JoinRequestsCard eventId={event.id} myRole={membership.role} requests={joinRequests} />}
          <LeftOutCard membership={membership} roster={roster.data} expenses={expenses.data} />
          <ChildShares
            membership={membership}
            roster={roster.data}
            expenses={expenses.data}
            changed={rateChanged}
            onReviewed={() => setRateChanged(null)}
          />

          <FilterBar
            search={
              <SearchField
                value={query}
                onChange={setQuery}
                label="Search participants"
                placeholder={manager ? 'Search by name, phone or email…' : 'Search by name…'}
              />
            }
            activeCount={showFormer ? 1 : 0}
            onClear={() => setShowFormer(false)}
            extra={
              <SegmentedControl label="View" options={VIEW_OPTIONS} value={view} onChange={setView} className="w-44" />
            }
          >
            {former.length > 0 && (
              <SwitchField
                label={`Show former members (${former.length})`}
                checked={showFormer}
                onChange={(e) => setShowFormer(e.target.checked)}
              />
            )}
          </FilterBar>

          {current.length === 1 && manager && !query && (
            <EmptyState
              icon={Users}
              title="Only you so far"
              description="Add the people coming along. They can be part of expenses straight away, and join with their own account through an invite link."
              action={
                <>
                  <Button icon={UserPlus} onClick={() => setAddOpen(true)}>
                    Add participant
                  </Button>
                  <Button variant="secondary" icon={UsersRound} onClick={() => setPicking(true)}>
                    Choose from groups
                  </Button>
                </>
              }
            />
          )}

          {visibleCurrent.length > 0 && view === 'table' ? (
            <MembersTable
              caption="Current participants"
              members={visibleCurrent}
              me={membership}
              onAction={onAction}
              contributions={contributions}
              currency={event.currency}
            />
          ) : visibleCurrent.length > 0 ? (
            <ul className="space-y-3" aria-label="Current participants">
              {visibleCurrent.map((member) => (
                <MemberRow
                  key={member.id}
                  member={member}
                  me={membership}
                  onAction={onAction}
                  contribution={contributions.get(member.id)}
                  currency={event.currency}
                />
              ))}
            </ul>
          ) : (
            query && <p className="text-sm text-ink-muted">No participants match “{query}”.</p>
          )}

          {showFormer && visibleFormer.length > 0 && (
            <section aria-labelledby="former-heading">
              <h3 id="former-heading" className="mb-3 text-sm font-semibold text-ink-muted">
                Former members
              </h3>
              {view === 'table' ? (
                <div className="opacity-80">
                  <MembersTable
                    caption="Former members"
                    members={visibleFormer}
                    me={membership}
                    onAction={onAction}
                    contributions={new Map()}
                    currency={event.currency}
                  />
                </div>
              ) : (
                <ul className="space-y-3 opacity-80" aria-label="Former members">
                  {visibleFormer.map((member) => (
                    <MemberRow
                      key={member.id}
                      member={member}
                      me={membership}
                      onAction={onAction}
                      currency={event.currency}
                    />
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}

      <AddParticipantModal
        open={addOpen}
        onClose={() => {
          setAddOpen(false)
          if (params.has('add'))
            setParams(
              (prev) => {
                const next = new URLSearchParams(prev)
                next.delete('add')
                return next
              },
              { replace: true },
            )
        }}
        eventId={event.id}
        myRole={membership.role}
        roster={roster.data}
        eventRate={event.child_rate}
        defaultPaise={defaultPaise}
        currency={event.currency}
        onInvited={setInvite}
      />
      {sharing && (
        <JoinLinkModal
          event={event}
          free={current.filter((m) => m.status === 'invited' && !m.is_child).length}
          onClose={() => setSharing(false)}
        />
      )}
      {picking && (
        <PeoplePickerModal
          sources={['groups', 'event']}
          title="Add participants"
          taken={peopleFromRoster(roster.data)}
          exceptEventId={event.id}
          onConfirm={addPicked}
          onClose={() => setPicking(false)}
        />
      )}
      {contacts && (
        <ContactReviewModal
          open
          onClose={() => setContacts(null)}
          eventId={event.id}
          contacts={contacts}
          roster={roster.data}
        />
      )}
      {viewed && (
        <ParticipantDetailModal
          eventId={event.id}
          member={viewed}
          note={inviteNote(viewed, manager)}
          contribution={contributions.get(viewed.id)}
          balance={balances.get(viewed.id)}
          expenses={expenses.data}
          currency={event.currency}
          canSeeHistory={manager || viewed.id === membership.id}
          canEdit={canEditMember(membership, viewed)}
          onEdit={() => onAction('edit', viewed)}
          onClose={() => setViewing(null)}
        />
      )}
      {edited && (
        <EditParticipantModal
          eventId={event.id}
          member={edited}
          canSetChild={
            membership.role === 'organizer' &&
            ['invited', 'active'].includes(edited.status) &&
            event.status !== 'completed'
          }
          eventRate={event.child_rate}
          defaultPaise={defaultPaise}
          contribution={contributions.get(edited.id)}
          currency={event.currency}
          onChildChanged={(before) => setRateChanged([{ id: before.id, before: memberRate(before) }])}
          onClose={() => setEditing(null)}
        />
      )}
      <InviteLinkModal
        open={Boolean(invite)}
        onClose={() => setInvite(null)}
        eventName={event.name}
        memberName={invite?.memberName}
        invitation={invite?.invitation}
      />
      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirmCopy?.title}
        message={confirmCopy?.message}
        confirmLabel={confirmCopy?.confirmLabel}
        tone={confirmCopy?.tone}
        pending={confirmPending}
        onConfirm={runConfirmed}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}
