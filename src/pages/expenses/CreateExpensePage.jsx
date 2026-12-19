import { ArrowLeft, CloudOff } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ButtonLink } from '@/components/common/Button'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { PageHeader } from '@/components/layout/PageHeader'
import { useEventMembership } from '@/context/eventMembershipContext'
import { ExpenseForm } from '@/features/expense-management/ExpenseForm'
import {
  canAddExpenses,
  expenseCandidates,
  isManager,
  newExpenseForm,
} from '@/features/expense-management/expenseRules'
import { useCategories, useCreateExpense } from '@/hooks/useExpenses'
import { useRoster } from '@/hooks/useMembers'
import { useCollection } from '@/hooks/useCollection'
import { usePageTitle } from '@/hooks/usePageTitle'
import { getErrorMessage } from '@/utils/errors'

/** Add an expense (spec §6.1). Receipts upload after the expense is saved. */
export default function CreateExpensePage() {
  const membership = useEventMembership()
  const { event } = membership
  usePageTitle(`Add expense · ${event.name}`)
  const navigate = useNavigate()
  const roster = useRoster(event.id)
  const categories = useCategories()
  const create = useCreateExpense(event.id)
  // One id per form: a retried submit returns the same expense instead of a second one.
  const [expenseId] = useState(() => crypto.randomUUID())

  const collection = useCollection(event.id)
  const fund = collection.data?.fund ?? null
  // Offline with nothing saved, the fund simply isn't offered.
  const collectionLoading = collection.isPending && collection.fetchStatus !== 'paused'
  const offlineMissing = [roster, categories].some((q) => q.isPending && q.fetchStatus === 'paused')
  const candidates = useMemo(() => expenseCandidates(roster.data), [roster.data])
  const defaults = useMemo(
    () => (roster.data && !collectionLoading ? newExpenseForm(membership, candidates, { fund: Boolean(fund) }) : null),
    [roster.data, membership, candidates, collectionLoading, fund],
  )
  const listUrl = `/events/${event.id}/expenses`
  const needsApproval = event.require_expense_approval && !isManager(membership.role)

  if (!canAddExpenses(membership)) return <Navigate to={listUrl} replace />

  function onSubmit(values, files) {
    create.mutate(
      { values, expenseId, files },
      {
        onSuccess: ({ queued, expense, failedReceipts }) => {
          if (queued) {
            toast.info('You’re offline. The expense is saved on this device and will sync when you’re back online.')
            navigate(listUrl, { replace: true })
            return
          }
          if (failedReceipts.length) {
            toast.warning(
              `Expense saved, but ${failedReceipts.length} receipt${failedReceipts.length === 1 ? '' : 's'} didn't upload: ${getErrorMessage(failedReceipts[0].error)}`,
            )
          } else {
            toast.success(expense.status === 'pending' ? 'Expense sent for approval.' : 'Expense added.')
          }
          navigate(`${listUrl}/${expense.id}`, { replace: true })
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )
  }

  const loadError = roster.error ?? categories.error

  return (
    <div className="mx-auto max-w-3xl">
      <ButtonLink to={listUrl} variant="ghost" size="sm" icon={ArrowLeft} className="mb-2 -ml-3">
        Expenses
      </ButtonLink>
      <PageHeader
        title="Add expense"
        description={
          needsApproval
            ? 'The organizer or an admin reviews it before it counts towards balances.'
            : 'It counts towards balances straight away.'
        }
      />
      {offlineMissing ? (
        <EmptyState
          icon={CloudOff}
          title="Not available offline yet"
          description="The people and categories for this event haven’t been loaded on this device. Add the expense when you’re back online."
        />
      ) : loadError ? (
        <ErrorMessage
          title="Couldn't load the form"
          error={loadError}
          onRetry={() => Promise.all([roster.refetch(), categories.refetch()])}
          retrying={roster.isFetching || categories.isFetching}
        />
      ) : !defaults || categories.isPending ? (
        <SkeletonBlock lines={8} label="Loading the form" />
      ) : (
        <ExpenseForm
          defaultValues={defaults}
          candidates={candidates}
          categories={categories.data}
          currency={event.currency}
          fund={fund}
          onSubmit={onSubmit}
          onCancel={() => navigate(listUrl)}
          submitting={create.isPending}
          submitLabel={needsApproval ? 'Send for approval' : 'Add expense'}
        />
      )}
    </div>
  )
}
