import {
  ArrowLeft,
  Ban,
  Check,
  CircleAlert,
  Clock,
  HandCoins,
  History,
  Paperclip,
  Pencil,
  Scale,
  Users,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { Button, ButtonLink } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { StatusBadge } from '@/components/common/StatusBadge'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { ConfirmDialog } from '@/components/modals/ConfirmDialog'
import { useEventMembership } from '@/context/eventMembershipContext'
import { CategoryIcon } from '@/features/expense-management/CategoryIcon'
import { ReceiptList } from '@/features/expense-management/ReceiptList'
import { ReceiptPicker } from '@/features/expense-management/ReceiptPicker'
import { ReviewModal } from '@/features/expense-management/ReviewModal'
import { expenseHistory, expensePermissions, splitLabel } from '@/features/expense-management/expenseRules'
import {
  useAddReceipts,
  useApproveExpense,
  useExpense,
  useRejectExpense,
  useRemoveReceipt,
  useVoidExpense,
} from '@/hooks/useExpenses'
import { useRoster } from '@/hooks/useMembers'
import { usePageTitle } from '@/hooks/usePageTitle'
import { cn } from '@/utils/cn'
import { childLabel, memberWeight } from '@/utils/childRates'
import { formatDate, formatDateTime, formatRelative } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { formatAmount } from '@/utils/money'

function Banner({ tone, icon: Icon, title, children, action }) {
  const tones = {
    pending: 'border-pending/40 bg-pending/10',
    pay: 'border-pay/30 bg-pay/5',
    muted: 'border-line bg-canvas',
  }
  return (
    <div className={cn('flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center', tones[tone])}>
      <Icon className="size-5 shrink-0 text-ink" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{title}</p>
        {children && <div className="mt-0.5 text-sm text-ink-muted">{children}</div>}
      </div>
      {action}
    </div>
  )
}

/** "Child · half" when that is the weight, nothing for a full part, otherwise the weight. */
function weightNote(split, member) {
  const weight = Number(split.weight)
  if (member?.is_child && weight === memberWeight(member)) return childLabel(member)
  return weight === 1 ? null : `weight ${weight}`
}

function PeopleList({ rows, currency, nameOf, meId, detail }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((row) => (
        <li key={row.member_id ?? row.source} className="flex items-center justify-between gap-3 py-2.5">
          <span className="min-w-0 truncate text-sm text-ink">
            {row.source === 'fund' ? 'Event fund' : nameOf(row.member_id)}
            {row.member_id === meId && <span className="text-ink-muted"> (you)</span>}
            {detail?.(row) && <span className="ml-2 text-xs text-ink-muted">{detail(row)}</span>}
          </span>
          <span className="shrink-0 text-sm font-medium text-ink tabular-nums">
            {formatAmount(row.amount, currency)}
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * One expense (spec §6): amount, payers, each person's share, receipts,
 * the review and edit history, and the actions the caller's role allows.
 */
export default function ExpenseDetailsPage() {
  const membership = useEventMembership()
  const { event } = membership
  const { expenseId } = useParams()
  const query = useExpense(event.id, expenseId)
  const roster = useRoster(event.id)
  const expense = query.data
  usePageTitle(`${expense?.title ?? 'Expense'} · ${event.name}`)

  const approve = useApproveExpense()
  const reject = useRejectExpense()
  const voidMutation = useVoidExpense()
  const addReceipts = useAddReceipts(event.id)
  const removeReceipt = useRemoveReceipt()
  const [dialog, setDialog] = useState(null) // 'approve' | 'reject' | 'void'
  const [removing, setRemoving] = useState(null) // attachment
  const [newFiles, setNewFiles] = useState([])

  const listUrl = `/events/${event.id}/expenses`
  const names = new Map((roster.data ?? []).map((m) => [m.id, m.display_name]))
  const nameOf = (memberId) => names.get(memberId) ?? 'Someone'
  const fail = (error) => toast.error(getErrorMessage(error))

  if (query.isPending) {
    return <SkeletonBlock lines={10} label="Loading the expense" />
  }
  if (query.isError) {
    return (
      <div className="space-y-4">
        <ButtonLink to={listUrl} variant="ghost" size="sm" icon={ArrowLeft} className="-ml-3">
          Expenses
        </ButtonLink>
        <ErrorMessage
          title="Couldn't load this expense"
          error={query.error}
          onRetry={query.error?.code === 'NOT_FOUND' ? undefined : () => query.refetch()}
          retrying={query.isFetching}
        />
      </div>
    )
  }

  const can = expensePermissions(membership, expense)
  const mine = expense.submitted_by === membership.id
  const lastRejection = expense.approvals
    .filter((a) => a.decision === 'rejected')
    .sort((a, b) => b.reviewed_at.localeCompare(a.reviewed_at))[0]
  const memberOf = (memberId) => roster.data?.find((m) => m.id === memberId)
  const splitRows = expense.splits
    .map((s) => ({ ...s, amount: s.share_amount }))
    .sort((a, b) => nameOf(a.member_id).localeCompare(nameOf(b.member_id)))
  const history = expenseHistory(expense, nameOf)

  function runReview(comment) {
    const vars = { expenseId: expense.id, version: expense.version }
    const done = (message) => () => {
      setDialog(null)
      toast.success(message)
    }
    const onError = (error) => {
      setDialog(null)
      fail(error)
      if (error?.code === 'PT409') query.refetch()
    }
    if (dialog === 'approve')
      approve.mutate({ ...vars, comments: comment }, { onSuccess: done('Expense approved.'), onError })
    if (dialog === 'reject')
      reject.mutate({ ...vars, reason: comment }, { onSuccess: done('Expense rejected.'), onError })
    if (dialog === 'void') {
      voidMutation.mutate({ expenseId: expense.id, reason: comment }, { onSuccess: done('Expense voided.'), onError })
    }
  }

  function uploadNew() {
    addReceipts.mutate(
      { expenseId: expense.id, files: newFiles },
      {
        onSuccess: ({ failed }) => {
          if (failed.length) {
            toast.error(
              `${failed.length} receipt${failed.length === 1 ? '' : 's'} didn't upload: ${getErrorMessage(failed[0].error)}`,
            )
            setNewFiles(failed.map((f) => f.file))
          } else {
            toast.success(newFiles.length === 1 ? 'Receipt added.' : 'Receipts added.')
            setNewFiles([])
          }
        },
        onError: fail,
      },
    )
  }

  function confirmRemove() {
    removeReceipt.mutate(removing.id, {
      onSuccess: () => {
        setRemoving(null)
        toast.success('Receipt removed.')
      },
      onError: (error) => {
        setRemoving(null)
        fail(error)
      },
    })
  }

  const reviewPending = approve.isPending || reject.isPending || voidMutation.isPending

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <ButtonLink to={listUrl} variant="ghost" size="sm" icon={ArrowLeft} className="-ml-3">
        Expenses
      </ButtonLink>

      <Card>
        <div className="flex items-start gap-3">
          <CategoryIcon icon={expense.category?.icon} className="size-12" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                className={cn(
                  'text-lg font-semibold break-words text-ink',
                  expense.status === 'voided' && 'line-through',
                )}
              >
                {expense.title}
              </h2>
              <StatusBadge kind="expense" status={expense.status} />
            </div>
            <p className="text-sm text-ink-muted">
              {expense.category?.name} · {formatDate(expense.expense_date)}
            </p>
          </div>
        </div>
        <p className="mt-4 text-3xl font-semibold text-ink tabular-nums">
          {formatAmount(expense.amount, event.currency)}
        </p>
        <p className="mt-1 text-sm text-ink-muted">
          Added by {nameOf(expense.submitted_by)}
          {mine && ' (you)'} ·{' '}
          <time dateTime={expense.created_at} title={formatDateTime(expense.created_at)}>
            {formatRelative(expense.created_at)}
          </time>
          {expense.status === 'approved' && expense.approved_by && expense.approved_by !== expense.submitted_by && (
            <> · Approved by {nameOf(expense.approved_by)}</>
          )}
        </p>
        {expense.description && <p className="mt-4 text-sm whitespace-pre-line text-ink">{expense.description}</p>}
        {expense.notes && (
          <p className="mt-3 rounded-lg bg-canvas p-3 text-sm whitespace-pre-line text-ink-muted">{expense.notes}</p>
        )}

        {(can.edit || can.void) && (
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
            {can.edit && (
              <ButtonLink to={`${listUrl}/${expense.id}/edit`} variant="secondary" icon={Pencil}>
                Edit
              </ButtonLink>
            )}
            {can.void && (
              <Button variant="secondary" icon={Ban} onClick={() => setDialog('void')}>
                Void
              </Button>
            )}
          </div>
        )}
      </Card>

      {expense.status === 'pending' &&
        (can.approve ? (
          <Banner
            tone="pending"
            icon={Clock}
            title="This expense needs your review"
            action={
              <div className="flex gap-2">
                <Button variant="secondary" icon={X} onClick={() => setDialog('reject')}>
                  Reject
                </Button>
                <Button icon={Check} onClick={() => setDialog('approve')}>
                  Approve
                </Button>
              </div>
            }
          >
            It doesn&apos;t count towards balances until it&apos;s approved.
          </Banner>
        ) : (
          <Banner tone="pending" icon={Clock} title="Waiting for approval">
            {mine
              ? 'The organizer or an admin will review it. It counts towards balances once approved.'
              : "It doesn't count towards balances until the organizer or an admin approves it."}
          </Banner>
        ))}
      {expense.status === 'rejected' && (
        <Banner
          tone="pay"
          icon={CircleAlert}
          title={`Rejected${lastRejection ? ` by ${nameOf(lastRejection.reviewer_id)}` : ''}`}
        >
          {lastRejection?.comments && <>“{lastRejection.comments}”. </>}
          {can.edit && mine ? 'Edit it to fix the problem and send it again.' : "It doesn't count towards balances."}
        </Banner>
      )}
      {expense.status === 'voided' && (
        <Banner tone="muted" icon={Ban} title="Voided">
          Kept for the record. It never counts towards balances.
        </Banner>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader
            icon={HandCoins}
            title="Paid by"
            description={expense.payments.length > 1 ? `${expense.payments.length} people` : undefined}
          />
          <PeopleList rows={expense.payments} currency={event.currency} nameOf={nameOf} meId={membership.id} />
        </Card>
        <Card>
          <CardHeader
            icon={Users}
            title="Split between"
            description={`${splitLabel(expense, roster.data)} · ${expense.splits.length} ${expense.splits.length === 1 ? 'person' : 'people'}`}
            action={
              can.edit && (
                <ButtonLink
                  to={`/events/${event.id}/split?view=splits&expense=${expense.id}`}
                  variant="ghost"
                  size="sm"
                  icon={Scale}
                >
                  Change split
                </ButtonLink>
              )
            }
          />
          <PeopleList
            rows={splitRows}
            currency={event.currency}
            nameOf={nameOf}
            meId={membership.id}
            detail={(row) =>
              row.split_type === 'percentage'
                ? `${Number(row.percentage)}%`
                : row.split_type === 'weighted'
                  ? weightNote(row, memberOf(row.member_id))
                  : null
            }
          />
        </Card>
      </div>

      <Card>
        <CardHeader icon={Paperclip} title="Receipts" />
        <ReceiptList
          attachments={expense.attachments}
          canRemove={can.receipts}
          onRemove={setRemoving}
          removingId={removeReceipt.isPending ? removing?.id : null}
        />
        {can.receipts && (
          <div className="mt-4 border-t border-line pt-4">
            <ReceiptPicker
              label="Add receipts"
              files={newFiles}
              onChange={setNewFiles}
              existingCount={expense.attachments.length}
              disabled={addReceipts.isPending}
            />
            {newFiles.length > 0 && (
              <Button className="mt-3" onClick={uploadNew} loading={addReceipts.isPending}>
                Upload {newFiles.length === 1 ? 'receipt' : `${newFiles.length} receipts`}
              </Button>
            )}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader icon={History} title="History" />
        <ol className="space-y-3" aria-label="Expense history">
          {history.map((item) => (
            <li key={item.key} className="text-sm">
              <p className="text-ink">{item.text}</p>
              {item.comment && <p className="text-ink-muted">“{item.comment}”</p>}
              <time dateTime={item.at} title={formatDateTime(item.at)} className="text-xs text-ink-muted">
                {formatRelative(item.at)}
              </time>
            </li>
          ))}
        </ol>
      </Card>

      {dialog && (
        <ReviewModal
          kind={dialog}
          expenseTitle={expense.title}
          pending={reviewPending}
          onConfirm={runReview}
          onClose={() => setDialog(null)}
        />
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        title="Remove this receipt?"
        message={`${removing?.file_name ?? 'The file'} will be deleted.`}
        confirmLabel="Remove"
        tone="danger"
        pending={removeReceipt.isPending}
        onConfirm={confirmRemove}
        onCancel={() => setRemoving(null)}
      />
    </div>
  )
}
