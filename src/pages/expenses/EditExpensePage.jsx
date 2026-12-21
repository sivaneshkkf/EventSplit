import { ArrowLeft } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Button, ButtonLink } from '@/components/common/Button'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { PageHeader } from '@/components/layout/PageHeader'
import { useEventMembership } from '@/context/eventMembershipContext'
import { ExpenseForm } from '@/features/expense-management/ExpenseForm'
import {
  expenseCandidates,
  expensePermissions,
  expenseToForm,
  isManager,
} from '@/features/expense-management/expenseRules'
import { useCategories, useExpense, useUpdateExpense } from '@/hooks/useExpenses'
import { useRoster } from '@/hooks/useMembers'
import { useCollection } from '@/hooks/useCollection'
import { usePageTitle } from '@/hooks/usePageTitle'
import { getErrorMessage } from '@/utils/errors'

/**
 * Edit an expense. The organizer and admins edit any expense that isn't
 * voided; participants edit their own while it's pending or rejected, which
 * sends it for approval again. The form carries the version it was loaded
 * with, so an edit made meanwhile by someone else isn't overwritten.
 */
export default function EditExpensePage() {
  const membership = useEventMembership()
  const { event } = membership
  const { expenseId } = useParams()
  const navigate = useNavigate()
  const expense = useExpense(event.id, expenseId)
  const roster = useRoster(event.id)
  const categories = useCategories()
  const update = useUpdateExpense(event.id)
  usePageTitle(`Edit ${expense.data?.title ?? 'expense'} · ${event.name}`)

  const detailsUrl = `/events/${event.id}/expenses/${expenseId}`
  const candidates = useMemo(
    () => (expense.data && roster.data ? expenseCandidates(roster.data, expense.data) : []),
    [expense.data, roster.data],
  )
  // The form reads these once when it mounts; it's keyed by version, so a newer
  // version (after Reload) starts a fresh form and a refetch keeps what's typed.
  const version = expense.data?.version
  const collection = useCollection(event.id)
  const fund = collection.data?.fund ?? null
  const defaults =
    expense.data && roster.data && !collection.isPending
      ? expenseToForm(expense.data, candidates, { fund: Boolean(fund) })
      : null

  function onSubmit(values, files) {
    update.mutate(
      { expenseId, version: expense.data.version, values, files },
      {
        onSuccess: ({ expense: saved, failedReceipts }) => {
          if (failedReceipts.length) {
            toast.warning(`Changes saved, but a receipt didn't upload: ${getErrorMessage(failedReceipts[0].error)}`)
          } else {
            toast.success(saved.status === 'pending' ? 'Changes saved and sent for approval.' : 'Changes saved.')
          }
          navigate(detailsUrl, { replace: true })
        },
        onError: (error) => {
          if (error?.code === 'PT409') {
            toast.error(getErrorMessage(error), {
              action: { label: 'Reload', onClick: () => expense.refetch() },
            })
          } else toast.error(getErrorMessage(error))
        },
      },
    )
  }

  const loadError = expense.error ?? roster.error ?? categories.error
  const allowed = expense.data && expensePermissions(membership, expense.data).edit
  const resubmits =
    expense.data &&
    event.require_expense_approval &&
    (expense.data.status === 'rejected' || (!isManager(membership.role) && expense.data.status !== 'pending'))

  return (
    <div className="mx-auto max-w-3xl">
      <ButtonLink to={detailsUrl} variant="ghost" size="sm" icon={ArrowLeft} className="mb-2 -ml-3">
        Back to expense
      </ButtonLink>
      <PageHeader title="Edit expense" description={expense.data?.title} />
      {loadError ? (
        <ErrorMessage
          title="Couldn't load this expense"
          error={loadError}
          onRetry={() => Promise.all([expense.refetch(), roster.refetch(), categories.refetch()])}
          retrying={expense.isFetching || roster.isFetching || categories.isFetching}
        />
      ) : !defaults || categories.isPending ? (
        <SkeletonBlock lines={8} label="Loading the expense" />
      ) : !allowed ? (
        <ErrorMessage
          title="You can't edit this expense"
          message={
            expense.data.status === 'voided'
              ? 'It has been voided.'
              : 'Only the organizer or an admin can change it now. Participants can edit their own expenses while they are pending or rejected.'
          }
          className="mt-2"
        />
      ) : (
        <ExpenseForm
          key={version}
          defaultValues={defaults}
          candidates={candidates}
          categories={categories.data}
          currency={event.currency}
          fund={fund}
          onSubmit={onSubmit}
          onCancel={() => navigate(detailsUrl)}
          submitting={update.isPending}
          submitLabel={resubmits ? 'Save and send for approval' : 'Save changes'}
          existingReceiptCount={expense.data.attachments.length}
          splitHref={`/events/${event.id}/split?view=splits&expense=${expenseId}`}
          note={
            expense.data.status === 'approved' && isManager(membership.role)
              ? 'It stays approved. Everyone sees the change in the expense history.'
              : undefined
          }
        />
      )}
      {allowed === false && (
        <Button variant="secondary" className="mt-4" onClick={() => navigate(detailsUrl)}>
          Back to expense
        </Button>
      )}
    </div>
  )
}
