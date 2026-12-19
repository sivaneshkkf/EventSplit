import { zodResolver } from '@hookform/resolvers/zod'
import { useId } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { Modal } from '@/components/modals/Modal'
import { useUpdateExpense } from '@/hooks/useExpenses'
import { getErrorMessage } from '@/utils/errors'
import { formatMoney, toPaise } from '@/utils/money'
import { expenseSchema, toExpenseValues } from '@/validations/expense.schemas'
import { expenseToForm, isManager, payerLabel } from './expenseRules'
import { SplitFields } from './SplitFields'

/**
 * Change who shares an expense and how (Split Management). Everything else
 * about the expense is kept; the save goes through update_expense with the
 * version the dialog opened with, so it never overwrites a newer edit. Same
 * rules as editing the expense: who may change it, and whether it goes back
 * for approval, are the server's.
 */
export function SplitExpenseModal({ expense, membership, candidates, fund, onClose }) {
  const { event } = membership
  const formId = useId()
  const defaults = expenseToForm(expense, candidates, { fund: Boolean(fund) })
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitted, isDirty },
  } = useForm({ resolver: zodResolver(expenseSchema), defaultValues: defaults })
  const values = { ...defaults, ...useWatch({ control }) }
  const update = useUpdateExpense(event.id)
  const nameOf = (id) => candidates.find((m) => m.id === id)?.display_name ?? 'Someone'
  const resubmits =
    event.require_expense_approval &&
    (expense.status === 'rejected' || (!isManager(membership.role) && expense.status !== 'pending'))

  const save = handleSubmit((form) =>
    update.mutate(
      { expenseId: expense.id, version: expense.version, values: toExpenseValues(form) },
      {
        onSuccess: ({ expense: saved }) => {
          toast.success(
            saved?.status === 'pending' && resubmits ? 'Split saved and sent for approval.' : 'Split saved.',
          )
          onClose()
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    ),
  )

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Split “${expense.title}”`}
      description={`${formatMoney(toPaise(expense.amount), event.currency)} · paid by ${payerLabel(expense, nameOf)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={update.isPending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={update.isPending} disabled={!isDirty}>
            {resubmits ? 'Save and send for approval' : 'Save split'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={save} noValidate>
        <SplitFields
          values={values}
          register={register}
          setValue={setValue}
          errors={errors}
          candidates={candidates}
          currency={event.currency}
          isSubmitted={isSubmitted}
        />
        {expense.status === 'approved' && isManager(membership.role) && (
          <p className="mt-3 text-sm text-ink-muted">It stays approved. Everyone sees the change in its history.</p>
        )}
        {(errors.payerRows || errors.payerId || errors.title || errors.amount || errors.categoryId) && (
          <p role="alert" className="mt-3 text-sm text-pay">
            Something else about this expense needs fixing first. Open the expense and edit it.
          </p>
        )}
      </form>
    </Modal>
  )
}
