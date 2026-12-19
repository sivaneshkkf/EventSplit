import { Contact, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { Skeleton } from '@/components/feedback/Skeleton'
import { SearchField } from '@/components/forms/SearchField'
import { SwitchField } from '@/components/forms/SwitchField'
import { ConfirmDialog } from '@/components/modals/ConfirmDialog'
import { useEventMembership } from '@/context/eventMembershipContext'
import { AddParticipantModal } from '@/features/participant-management/AddParticipantModal'
import { ContactReviewModal } from '@/features/participant-management/ContactReviewModal'
import { InviteLinkModal } from '@/features/participant-management/InviteLinkModal'
import { MemberRow } from '@/features/participant-management/MemberRow'
import { canManageMembers, matchesMemberSearch, splitRoster } from '@/features/participant-management/memberRules'
import {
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
 * Participants (spec §5.4): the roster with roles and join status; for the
 * organizer and admins, adding people by hand or from contacts, invite links
 * and removing people; for the organizer, roles and handing over the event.
 * Paid, share and balance per person arrive with the money engine (Phase 6).
 */
export default function ParticipantsPage() {
  const membership = useEventMembership()
  const { event } = membership
  usePageTitle(`Participants · ${event?.name ?? 'Event'}`)
  const navigate = useNavigate()
  const roster = useRoster(event.id)
  const balances = balancesById(useBalances(event.id).data)
  const manager = canManageMembers(membership.role)

  const [query, setQuery] = useState('')
  const [showFormer, setShowFormer] = useState(false)
  // ?add=1 (the dashboard's "Add Participant") opens the add dialog straight away.
  const [params, setParams] = useSearchParams()
  const [addOpen, setAddOpen] = useState(() => manager && params.get('add') === '1')
  const [contacts, setContacts] = useState(null)
  const [invite, setInvite] = useState(null) // { invitation, memberName }
  const [confirm, setConfirm] = useState(null) // { kind, member }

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

  function onAction(kind, member) {
    switch (kind) {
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Participants</h2>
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
            <Button icon={UserPlus} onClick={() => setAddOpen(true)}>
              Add participant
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
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <SearchField
              value={query}
              onChange={setQuery}
              label="Search participants"
              placeholder={manager ? 'Search by name, phone or email…' : 'Search by name…'}
              className="min-w-0 flex-1"
            />
            {former.length > 0 && (
              <SwitchField
                label={`Show former members (${former.length})`}
                checked={showFormer}
                onChange={(e) => setShowFormer(e.target.checked)}
                className="sm:shrink-0"
              />
            )}
          </div>

          {current.length === 1 && manager && !query && (
            <EmptyState
              icon={Users}
              title="Only you so far"
              description="Add the people coming along. They can be part of expenses straight away, and join with their own account through an invite link."
              action={
                <Button icon={UserPlus} onClick={() => setAddOpen(true)}>
                  Add participant
                </Button>
              }
            />
          )}

          {visibleCurrent.length > 0 ? (
            <ul className="space-y-3" aria-label="Current participants">
              {visibleCurrent.map((member) => (
                <MemberRow
                  key={member.id}
                  member={member}
                  me={membership}
                  onAction={onAction}
                  balance={balances.get(member.id)}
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
              <ul className="space-y-3 opacity-80" aria-label="Former members">
                {visibleFormer.map((member) => (
                  <MemberRow
                    key={member.id}
                    member={member}
                    me={membership}
                    onAction={onAction}
                    balance={balances.get(member.id)}
                    currency={event.currency}
                  />
                ))}
              </ul>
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
        onInvited={setInvite}
      />
      {contacts && (
        <ContactReviewModal
          open
          onClose={() => setContacts(null)}
          eventId={event.id}
          contacts={contacts}
          roster={roster.data}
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
