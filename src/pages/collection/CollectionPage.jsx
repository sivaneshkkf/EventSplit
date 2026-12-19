import {
  CircleAlert,
  CircleCheck,
  CloudOff,
  HandCoins,
  ListPlus,
  Lock,
  LockOpen,
  PiggyBank,
  RefreshCw,
  SlidersHorizontal,
  Users,
  Wallet,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/common/Badge'
import { Button, ButtonLink } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { StatCard } from '@/components/cards/StatCard'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { SearchField } from '@/components/forms/SearchField'
import { SelectField } from '@/components/forms/SelectField'
import { ConfirmDialog } from '@/components/modals/ConfirmDialog'
import { DataTable } from '@/components/tables/DataTable'
import { useEventMembership } from '@/context/eventMembershipContext'
import { ExpectedAmountModal, RecordCollectionModal, ReversePaymentModal } from '@/features/collection/CollectionModals'
import {
  COLLECTION_FILTERS,
  COLLECTION_SORTS,
  COLLECTION_STATUS,
  collectionPermissions,
  collectionStatus,
  collectionSummary,
  filterCollectionRows,
  isOverdue,
  remainingPaise,
} from '@/features/collection/collectionRules'
import { MemberPaymentsModal } from '@/features/collection/MemberPaymentsModal'
import { QuickEntryModal } from '@/features/collection/QuickEntryModal'
import { useCollection, useCollectionDrafts, useSetCollectionStatus } from '@/hooks/useCollection'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { usePageTitle } from '@/hooks/usePageTitle'
import { eventPath } from '@/config/navigation'
import { formatDate } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { formatMoney, toPaise } from '@/utils/money'

function ProgressBar({ summary, currency }) {
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="text-ink">
          <strong className="tabular-nums">{formatMoney(summary.receivedPaise, currency)}</strong>
          <span className="text-ink-muted"> of {formatMoney(summary.expectedPaise, currency)}</span>
        </span>
        <span className="font-medium text-ink tabular-nums">{summary.percent}% collected</span>
      </div>
      <div
        className="mt-2 h-2.5 overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-label="Collection progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Number(summary.percent)}
      >
        <div
          className="h-full rounded-full bg-brand-strong"
          style={{ width: `${Math.min(100, Number(summary.percent))}%` }}
        />
      </div>
    </div>
  )
}

function DraftsCard({ drafts, nameOf, currency, online, onSync, syncing, onDiscard, onRetry }) {
  if (!drafts.length) return null
  return (
    <Card className="border-pending/40">
      <CardHeader
        title="Waiting to sync"
        description="Saved on this device while offline. Not received yet: they count only once the server records them."
        action={
          online && (
            <Button variant="secondary" size="sm" icon={RefreshCw} loading={syncing} onClick={onSync}>
              Sync now
            </Button>
          )
        }
      />
      <ul className="divide-y divide-line rounded-lg border border-line">
        {drafts.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
            <span className="font-medium text-ink">{nameOf(d.values.memberId)}</span>
            <span className="tabular-nums">{formatMoney(toPaise(d.values.amount), currency)}</span>
            <span className="text-ink-muted">{formatDate(d.values.paidOn)}</span>
            {d.status === 'failed' ? (
              <Badge tone="pay">Not recorded</Badge>
            ) : (
              <Badge tone="pending">Pending sync</Badge>
            )}
            <span className="ml-auto flex gap-1">
              {d.status === 'failed' && (
                <Button variant="ghost" size="sm" onClick={() => onRetry(d.id)}>
                  Try again
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => onDiscard(d.id)}>
                Discard
              </Button>
            </span>
            {d.error && <p className="w-full text-xs text-pay">{d.error}</p>}
          </li>
        ))}
      </ul>
    </Card>
  )
}

/**
 * Initial collection (INITIAL_COLLECTION_SPEC §5–§8, §12): expected and
 * received per participant, single and quick payment entry, history,
 * and reversals. The fund itself (ledger, refunds, adjustments) is on the
 * Event Fund page. Every number
 * comes from the database; the screen only adds up what it is given.
 */
export default function CollectionPage() {
  const membership = useEventMembership()
  const { event } = membership
  usePageTitle(`Collection · ${event.name}`)
  const collection = useCollection(event.id)
  const drafts = useCollectionDrafts(event.id)
  const setStatus = useSetCollectionStatus(event.id)
  const online = useOnlineStatus()
  const [filters, setFilters] = useState({ query: '', status: '', sort: 'name' })
  const [modal, setModal] = useState(null) // { kind, ...props }
  const close = () => setModal(null)
  const currency = event.currency
  const money = (p) => formatMoney(p, currency)

  if (collection.isPending)
    return (
      <SkeletonBlock lines={6} label="Loading the collection" className="rounded-xl border border-line bg-card p-4" />
    )
  if (collection.isError)
    return (
      <ErrorMessage
        title="Couldn't load the collection"
        error={collection.error}
        onRetry={() => collection.refetch()}
        retrying={collection.isFetching}
      />
    )

  const { settings, fund, members } = collection.data
  const can = collectionPermissions(membership, settings)
  if (!settings)
    return (
      <EmptyState
        icon={PiggyBank}
        title="No initial collection"
        description={
          membership.role === 'organizer'
            ? 'Ask everyone for an advance contribution before the trip. The money forms the event fund, which can pay for expenses.'
            : 'The organizer hasn’t set up an initial collection for this event.'
        }
        action={
          can.configure && (
            <ButtonLink to={`/events/${event.id}/settings`} icon={SlidersHorizontal}>
              Set up the collection
            </ButtonLink>
          )
        }
      />
    )

  const summary = collectionSummary(members)
  const rows = filterCollectionRows(members, filters)
  const byId = new Map(members.map((m) => [m.memberId, m]))
  const nameOf = (id) => byId.get(id)?.name ?? 'Someone'
  const fundPaise = fund?.balancePaise ?? 0
  const closed = settings.status === 'closed'
  const overdue = isOverdue(settings)
  const isMe = (id) => id === membership.id
  const canOpen = (m) => can.viewAllHistory || isMe(m.memberId)

  function toggleStatus() {
    setStatus.mutate(closed ? 'active' : 'closed', {
      onSuccess: () => {
        toast.success(closed ? 'Collection reopened.' : 'Collection closed.')
        close()
      },
      onError: (error) => toast.error(getErrorMessage(error)),
    })
  }

  const columns = [
    {
      key: 'name',
      header: 'Participant',
      render: (m) => (
        <span className="font-medium">
          {m.name}
          {isMe(m.memberId) && <span className="text-ink-muted"> (you)</span>}
        </span>
      ),
    },
    { key: 'expected', header: 'Expected', align: 'right', render: (m) => money(m.expectedPaise) },
    { key: 'received', header: 'Received', align: 'right', render: (m) => money(m.receivedPaise) },
    { key: 'pending', header: 'Pending', align: 'right', render: (m) => money(remainingPaise(m)) },
    {
      key: 'status',
      header: 'Status',
      render: (m) => {
        const s = COLLECTION_STATUS[collectionStatus(m)]
        return <Badge tone={s.tone}>{s.label}</Badge>
      },
    },
    {
      key: 'action',
      header: <span className="sr-only">Action</span>,
      align: 'right',
      render: (m) => rowActions(m),
    },
  ]

  function rowActions(m) {
    const owe = remainingPaise(m) > 0
    return (
      <span className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
        {can.record && owe && (
          <Button size="sm" variant="secondary" onClick={() => setModal({ kind: 'record', memberId: m.memberId })}>
            Record
          </Button>
        )}
        {canOpen(m) && (
          <Button size="sm" variant="ghost" onClick={() => setModal({ kind: 'member', memberId: m.memberId })}>
            View
          </Button>
        )}
      </span>
    )
  }

  const openMember = (memberId) => setModal({ kind: 'member', memberId })

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Initial collection</h2>
          <p className="text-sm text-ink-muted">
            {money(settings.defaultPaise)} per participant
            {settings.collectionType === 'custom' ? ' by default, with individual amounts' : ''}
            {settings.deadline ? ` · due ${formatDate(settings.deadline)}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2" data-print="hide">
          {can.record && (
            <>
              <Button
                variant="secondary"
                icon={ListPlus}
                onClick={() => setModal({ kind: 'quick' })}
                disabled={!online}
              >
                Quick entry
              </Button>
              <Button icon={HandCoins} onClick={() => setModal({ kind: 'record' })}>
                Record payment
              </Button>
            </>
          )}
        </div>
      </div>

      {!online && (
        <div
          role="status"
          className="flex gap-3 rounded-xl border border-pending/40 bg-pending/10 p-3 text-sm text-ink"
        >
          <CloudOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          You’re offline. Payments you record are saved on this device and marked “pending sync”; they count only once
          the server records them.
        </div>
      )}
      {closed && (
        <div role="status" className="flex gap-3 rounded-xl border border-line bg-canvas p-3 text-sm text-ink">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          The collection is closed{settings.closedAt ? ` (since ${formatDate(settings.closedAt)})` : ''}. No more
          payments are taken; refunds and adjustments still are.
        </div>
      )}
      {!closed && summary.complete && (
        <div
          role="status"
          className="flex gap-3 rounded-xl border border-receive/40 bg-receive/10 p-3 text-sm text-ink"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Fully collected: everyone has paid their contribution.
        </div>
      )}
      {!closed && overdue && !summary.complete && (
        <div role="status" className="flex gap-3 rounded-xl border border-pay/30 bg-pay/5 p-3 text-sm text-ink">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          The deadline ({formatDate(settings.deadline)}) has passed and {money(summary.remainingPaise)} is still
          pending.
        </div>
      )}

      <DraftsCard
        drafts={drafts.drafts}
        nameOf={nameOf}
        currency={currency}
        online={online}
        syncing={drafts.syncing}
        onSync={async () => {
          const result = await drafts.sync()
          if (result?.synced)
            toast.success(`${result.synced} saved ${result.synced === 1 ? 'payment' : 'payments'} recorded.`)
          if (result?.failed)
            toast.error(
              `${result.failed} saved ${result.failed === 1 ? 'payment was' : 'payments were'} refused. See why below.`,
            )
        }}
        onDiscard={drafts.discard}
        onRetry={drafts.retry}
      />

      <section aria-label="Collection overview" className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <StatCard
            label="Expected collection"
            icon={Users}
            value={money(summary.expectedPaise)}
            hint={`${summary.people} ${summary.people === 1 ? 'participant' : 'participants'}`}
          />
          <StatCard
            label="Total received"
            icon={Wallet}
            tone="receive"
            value={money(summary.receivedPaise)}
            hint={`${summary.percent}% collected`}
          />
          <StatCard
            label="Pending collection"
            icon={HandCoins}
            tone={summary.remainingPaise ? 'pending' : 'default'}
            value={money(summary.remainingPaise)}
            hint="Still to collect"
          />
          <StatCard label="Fully paid" value={summary.paidCount} hint="Participants" />
          <StatCard label="Partially paid" value={summary.partialCount} hint="Participants" />
          <StatCard label="Unpaid" value={summary.unpaidCount} hint="Participants" />
        </div>
        <Card>
          <ProgressBar summary={summary} currency={currency} />
        </Card>
      </section>

      <section aria-label="Participants" className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]" data-print="hide">
          <SearchField
            label="Search participants"
            placeholder="Search participants"
            value={filters.query}
            onChange={(query) => setFilters((f) => ({ ...f, query }))}
          />
          <SelectField
            label="Status"
            options={COLLECTION_FILTERS}
            value={filters.status}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
          />
          <SelectField
            label="Sort by"
            options={COLLECTION_SORTS}
            value={filters.sort}
            onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value }))}
          />
        </div>
        <DataTable
          caption="Participant collection"
          columns={columns}
          rows={rows}
          rowKey={(m) => m.memberId}
          onRowClick={(m) => canOpen(m) && openMember(m.memberId)}
          empty={
            members.length
              ? { title: 'No one matches', description: 'Try another search or filter.' }
              : {
                  title: 'No participants yet',
                  description: 'Add people on the Participants tab; each gets the default contribution.',
                }
          }
          renderMobileCard={(m) => {
            const s = COLLECTION_STATUS[collectionStatus(m)]
            return (
              <div className="rounded-xl border border-line bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 truncate font-medium text-ink">
                    {m.name}
                    {isMe(m.memberId) && <span className="text-ink-muted"> (you)</span>}
                  </p>
                  <Badge tone={s.tone}>{s.label}</Badge>
                </div>
                <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
                  {[
                    ['Expected', m.expectedPaise],
                    ['Received', m.receivedPaise],
                    ['Pending', remainingPaise(m)],
                  ].map(([label, p]) => (
                    <div key={label}>
                      <dt className="text-xs text-ink-muted">{label}</dt>
                      <dd className="font-semibold text-ink tabular-nums">{money(p)}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-3 flex justify-end">{rowActions(m)}</div>
              </div>
            )
          }}
        />
      </section>

      {fund && (
        <Card>
          <CardHeader
            title="Event fund"
            description="Collected money is held in the event fund. Its full history, refunds and adjustments are on the Event Fund page."
            action={
              <div className="flex flex-wrap gap-2" data-print="hide">
                <ButtonLink to={eventPath(event.id, 'fund')} variant="secondary" size="sm" icon={PiggyBank}>
                  Open event fund
                </ButtonLink>
                {can.close && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={closed ? LockOpen : Lock}
                    onClick={() => setModal({ kind: 'status' })}
                  >
                    {closed ? 'Reopen collection' : 'Close collection'}
                  </Button>
                )}
              </div>
            }
          />
          <p className="text-sm text-ink-muted">
            Current balance{' '}
            <strong className={fundPaise > 0 ? 'text-receive tabular-nums' : 'text-ink tabular-nums'}>
              {money(fundPaise)}
            </strong>
          </p>
        </Card>
      )}

      {modal?.kind === 'record' && (
        <RecordCollectionModal
          eventId={event.id}
          members={members}
          currency={currency}
          initialMemberId={modal.memberId}
          onClose={() => {
            close()
            drafts.refresh()
          }}
        />
      )}
      {modal?.kind === 'quick' && (
        <QuickEntryModal eventId={event.id} members={members} currency={currency} onClose={close} />
      )}
      {modal?.kind === 'member' && byId.get(modal.memberId) && (
        <MemberPaymentsModal
          eventId={event.id}
          member={byId.get(modal.memberId)}
          currency={currency}
          permissions={can}
          onClose={close}
          onRecord={() => setModal({ kind: 'record', memberId: modal.memberId })}
          onAdjustExpected={() => setModal({ kind: 'expected', memberId: modal.memberId })}
          onReverse={(payment) => setModal({ kind: 'reverse', memberId: modal.memberId, payment })}
        />
      )}
      {modal?.kind === 'expected' && (
        <ExpectedAmountModal
          member={byId.get(modal.memberId)}
          defaultPaise={settings.defaultPaise}
          currency={currency}
          onClose={close}
        />
      )}
      {modal?.kind === 'reverse' && (
        <ReversePaymentModal
          payment={modal.payment}
          memberName={nameOf(modal.memberId)}
          currency={currency}
          onClose={close}
        />
      )}
      <ConfirmDialog
        open={modal?.kind === 'status'}
        title={closed ? 'Reopen the collection?' : 'Close the collection?'}
        message={
          closed
            ? 'Payments can be recorded again.'
            : `No more contributions will be recorded${summary.remainingPaise ? ` (${money(summary.remainingPaise)} is still pending)` : ''}. Refunds and adjustments still work, and you can reopen it.`
        }
        confirmLabel={closed ? 'Reopen' : 'Close collection'}
        pending={setStatus.isPending}
        onConfirm={toggleStatus}
        onCancel={close}
      />
    </div>
  )
}
