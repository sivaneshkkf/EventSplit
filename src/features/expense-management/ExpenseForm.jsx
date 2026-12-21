import { zodResolver } from '@hookform/resolvers/zod'
import { FileText, Settings2, Users, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/common/Button'
import { Card, CardHeader } from '@/components/common/Card'
import { FUND_PAYER_ID } from '@/config/constants'
import { Link } from 'react-router'
import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { SelectField } from '@/components/forms/SelectField'
import { TextareaField } from '@/components/forms/TextareaField'
import { TextField } from '@/components/forms/TextField'
import { controlClasses } from '@/components/forms/fieldStyles'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/utils/cn'
import { formatMoney } from '@/utils/money'
import { expenseSchema, payerProgress, previewSplit, toExpenseValues } from '@/validations/expense.schemas'
import { SPLIT_TYPE_LABELS } from './expenseRules'
import { CategoryModal } from './CategoryModal'
import { ReceiptPicker } from './ReceiptPicker'

const rootError = (error) => error?.root?.message ?? error?.message
/** The first per-row message in a field-array error (e.g. shareRows.2.percent). */
const firstRowError = (error) =>
  Array.isArray(error)
    ? error.flatMap((row) => Object.values(row ?? {})).find((field) => field?.message)?.message
    : undefined

/**
 * Add / edit expense (spec §6.1–§6.4). Who shares the expense and how is not
 * chosen here: a new expense is shared equally by everyone (newExpenseForm),
 * an edited one keeps its split, and the split is changed on the Split
 * Management screen (SplitFields). The form shows a summary of the split; it
 * still validates it, since a new amount must fit it. The server computes
 * the shares again and is the authority.
 *
 * `splitHref`: link to change this expense's split (editing); none when adding.
 * `candidates` are the members who may be on the expense (from
 * expenseCandidates). `onSubmit(values, files)` gets the service payload.
 * `fund`: the event's fund ({ balancePaise }) when it has an initial
 * collection; the fund can then pay all or part of the expense.
 */
export function ExpenseForm({
  defaultValues,
  candidates,
  categories,
  currency = 'INR',
  fund = null,
  onSubmit,
  onCancel,
  submitting = false,
  submitLabel = 'Save expense',
  existingReceiptCount = 0,
  showReceipts = true,
  note,
  splitHref,
}) {
  const { user } = useAuth()
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitted },
  } = useForm({ resolver: zodResolver(expenseSchema), defaultValues })
  const form = useWatch({ control }) ?? defaultValues
  const [files, setFiles] = useState([])
  const [categoriesOpen, setCategoriesOpen] = useState(false)

  const values = { ...defaultValues, ...form }
  const { shares } = previewSplit(values)
  const progress = payerProgress(values)
  const money = (paise) => formatMoney(paise, currency)
  const nameOf = (memberId) =>
    memberId === FUND_PAYER_ID ? 'Event fund' : (candidates.find((m) => m.id === memberId)?.display_name ?? 'Someone')
  const hasFund =
    Boolean(fund) || values.payerMode === 'fund' || values.payerRows.some((r) => r.memberId === FUND_PAYER_ID)
  // The spec's form has no description; older expenses that have one keep the field.
  const showDescription = Boolean(defaultValues.description?.trim())
  const statusSuffix = (m) => (['left', 'removed'].includes(m.status) ? ` (${m.status})` : '')

  const categoryOptions = (categories ?? [])
    .filter((c) => c.is_default || c.created_by === user?.id || c.id === defaultValues.categoryId)
    .map((c) => ({ value: c.id, label: c.is_default ? c.name : `${c.name} (custom)` }))

  const revalidate = isSubmitted ? { shouldValidate: true } : {}

  const submit = handleSubmit((formValues) => onSubmit(toExpenseValues(formValues), files))
  const sharers = values.shareRows.filter((row) => row.selected)
  const everyone = sharers.length === values.shareRows.length
  // Equal shares can differ by a paisa (₹1000 / 3): show the range then.
  const equalShares = values.splitType === 'equal' ? sharers.map((row) => shares[row.memberId]) : []
  const equalShare =
    equalShares.length && equalShares.every((paise) => paise !== undefined)
      ? { low: Math.min(...equalShares), high: Math.max(...equalShares) }
      : undefined
  const splitProblem = rootError(errors.shareRows) ?? firstRowError(errors.shareRows)

  return (
    <>
      <form onSubmit={submit} noValidate className="space-y-5">
        <Card>
          <CardHeader icon={FileText} title="Details" />
          <div className="space-y-5">
            <TextField
              label="Title"
              required
              placeholder="Hotel, Petrol, Dinner…"
              maxLength={120}
              autoComplete="off"
              error={errors.title?.message}
              {...register('title')}
            />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField
                label={`Amount (${currency})`}
                required
                inputMode="decimal"
                placeholder="0.00"
                autoComplete="off"
                error={errors.amount?.message}
                {...register('amount')}
              />
              <TextField
                label="Date"
                type="date"
                required
                error={errors.expenseDate?.message}
                {...register('expenseDate')}
              />
            </div>
            <SelectField
              label="Category"
              required
              placeholder="Choose a category"
              options={categoryOptions}
              error={errors.categoryId?.message}
              {...register('categoryId')}
            />
            <div className="-mt-3">
              <Button
                variant="ghost"
                size="sm"
                icon={Settings2}
                className="-ml-3"
                onClick={() => setCategoriesOpen(true)}
              >
                Add or manage categories
              </Button>
            </div>
            {showDescription && (
              <TextareaField
                label="Description"
                rows={2}
                maxLength={2000}
                placeholder="What was it for?"
                error={errors.description?.message}
                {...register('description')}
              />
            )}
            <TextareaField
              label="Notes"
              rows={2}
              maxLength={2000}
              error={errors.notes?.message}
              {...register('notes')}
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            icon={Wallet}
            title="Payment source"
            description={
              hasFund
                ? 'The event fund (money collected for the event), or someone’s own money. Mixed: the fund paid part.'
                : 'Who paid from their own money: one person, or several who each paid part.'
            }
          />
          <SegmentedControl
            label="Payment source"
            value={values.payerMode}
            onChange={(mode) => setValue('payerMode', mode, { shouldDirty: true, ...revalidate })}
            options={[
              ...(hasFund ? [{ value: 'fund', label: 'Event Fund' }] : []),
              { value: 'single', label: hasFund ? 'Personal payment' : 'One person' },
              { value: 'multiple', label: hasFund ? 'Mixed' : 'Several people' },
            ]}
            className="mb-4"
          />
          {values.payerMode === 'fund' ? (
            <p className="rounded-lg bg-canvas p-3 text-sm text-ink">
              Paid from the event fund
              {fund ? (
                <>
                  {' '}
                  (balance <strong className="tabular-nums">{money(fund.balancePaise)}</strong>)
                </>
              ) : null}
              . It comes out of the fund once the expense is approved; only the organizer or an admin can approve
              spending from the fund.
            </p>
          ) : values.payerMode === 'single' ? (
            <SelectField
              label="Paid by"
              required
              placeholder="Choose who paid"
              options={candidates.map((m) => ({ value: m.id, label: `${m.display_name}${statusSuffix(m)}` }))}
              error={errors.payerId?.message}
              {...register('payerId')}
            />
          ) : (
            <div className="space-y-3">
              <ul
                className="divide-y divide-line rounded-lg border border-line"
                aria-label="Amount paid by each person"
              >
                {values.payerRows.map((row, index) => (
                  <li key={row.memberId} className="flex items-center gap-3 px-3 py-2">
                    <label htmlFor={`payer-${row.memberId}`} className="min-w-0 flex-1 truncate text-sm text-ink">
                      {nameOf(row.memberId)}
                    </label>
                    <div className="w-32 shrink-0">
                      <input
                        id={`payer-${row.memberId}`}
                        inputMode="decimal"
                        placeholder="0.00"
                        autoComplete="off"
                        className={controlClasses(Boolean(errors.payerRows?.[index]?.amount), 'text-right')}
                        aria-invalid={errors.payerRows?.[index]?.amount ? true : undefined}
                        {...register(`payerRows.${index}.amount`)}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              {progress.leftPaise !== null && (
                <p
                  className={cn('text-sm', progress.leftPaise === 0 ? 'font-medium text-ink' : 'text-ink-muted')}
                  aria-live="polite"
                >
                  {money(progress.paidPaise)} covered ·{' '}
                  {progress.leftPaise >= 0
                    ? `${money(progress.leftPaise)} left`
                    : `${money(-progress.leftPaise)} too much`}
                </p>
              )}
              {rootError(errors.payerRows) && <p className="text-sm text-pay">{rootError(errors.payerRows)}</p>}
              {firstRowError(errors.payerRows) && <p className="text-sm text-pay">{firstRowError(errors.payerRows)}</p>}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader icon={Users} title="Shared by" />
          <p className="text-sm text-ink" aria-live="polite">
            {values.splitType === 'equal'
              ? everyone
                ? `Everyone shares it equally (${sharers.length} ${sharers.length === 1 ? 'person' : 'people'})`
                : `Shared equally by ${sharers.length} of ${values.shareRows.length} people`
              : `${SPLIT_TYPE_LABELS[values.splitType]} between ${sharers.length} ${sharers.length === 1 ? 'person' : 'people'}`}
            {equalShare !== undefined && (
              <>
                {' · '}
                <span className="font-medium tabular-nums">
                  {equalShare.low === equalShare.high
                    ? money(equalShare.low)
                    : `${money(equalShare.low)}–${money(equalShare.high)}`}{' '}
                  each
                </span>
              </>
            )}
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            {splitHref ? (
              <>
                To change who shares it or how, use{' '}
                <Link to={splitHref} className="font-medium text-brand-strong hover:underline">
                  Split Management
                </Link>
                .
              </>
            ) : (
              'To share it differently, change its split on the Split Management screen after saving.'
            )}
          </p>
          {splitProblem && (
            <p className="mt-2 text-sm text-pay" role="alert">
              {splitProblem} Change the split on Split Management first, or keep the amount it was split for.
            </p>
          )}
        </Card>

        {showReceipts && (
          <Card>
            <ReceiptPicker
              files={files}
              onChange={setFiles}
              existingCount={existingReceiptCount}
              disabled={submitting}
            />
          </Card>
        )}

        {note && <p className="text-sm text-ink-muted">{note}</p>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {onCancel && (
            <Button variant="secondary" onClick={onCancel} disabled={submitting}>
              Cancel
            </Button>
          )}
          <Button type="submit" loading={submitting}>
            {submitLabel}
          </Button>
        </div>
      </form>

      <CategoryModal
        open={categoriesOpen}
        onClose={() => setCategoriesOpen(false)}
        categories={categories}
        onCreated={(category) => setValue('categoryId', category.id, { shouldDirty: true, shouldValidate: true })}
      />
    </>
  )
}
