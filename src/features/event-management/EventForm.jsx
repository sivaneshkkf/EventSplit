import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/common/Button'
import { SelectField } from '@/components/forms/SelectField'
import { SwitchField } from '@/components/forms/SwitchField'
import { TextareaField } from '@/components/forms/TextareaField'
import { TextField } from '@/components/forms/TextField'
import { CURRENCIES, EVENT_TYPES } from '@/config/constants'
import { EVENT_FORM_DEFAULTS, eventSchema } from '@/validations/event.schemas'

/**
 * Create / edit event form (spec §5.3). Validation errors sit next to their
 * fields; both submit buttons are disabled while saving.
 *
 * - mode="create": "Create event" and "Save as draft". `onSubmit(values, { asDraft })`.
 * - mode="edit":   "Save changes", enabled once something changed.
 *
 * `children` is rendered before the buttons (the create page puts the cover
 * image picker and the collection settings there). It may be a function of
 * { currency } to follow the currency chosen above. `currencyLocked` disables the currency once the event
 * has expenses, which the database also enforces.
 */
export function EventForm({
  mode = 'create',
  defaultValues,
  onSubmit,
  submitting = false,
  currencyLocked = false,
  children,
}) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(eventSchema),
    defaultValues: defaultValues ?? EVENT_FORM_DEFAULTS,
  })

  useEffect(() => {
    if (defaultValues) reset(defaultValues)
  }, [defaultValues, reset])

  const currency = useWatch({ control, name: 'currency' }) || 'INR'
  const submitWith = (asDraft) => handleSubmit((values) => onSubmit(values, { asDraft }))

  return (
    <form onSubmit={submitWith(false)} noValidate className="space-y-5">
      <TextField
        label="Event name"
        required
        placeholder="Ooty Friends Trip"
        autoComplete="off"
        maxLength={120}
        error={errors.name?.message}
        {...register('name')}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          label="Event type"
          required
          options={EVENT_TYPES}
          error={errors.eventType?.message}
          {...register('eventType')}
        />
        <TextField
          label="Location"
          placeholder="Ooty, Tamil Nadu"
          autoComplete="off"
          maxLength={200}
          error={errors.location?.message}
          {...register('location')}
        />
      </div>

      <TextareaField
        label="Description"
        rows={3}
        maxLength={2000}
        placeholder="What's the plan?"
        error={errors.description?.message}
        {...register('description')}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Start date"
          type="date"
          required
          error={errors.startDate?.message}
          {...register('startDate')}
        />
        <TextField
          label="End date"
          type="date"
          hint="Leave empty for a one-day event."
          error={errors.endDate?.message}
          {...register('endDate')}
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          label="Currency"
          required
          options={CURRENCIES}
          disabled={currencyLocked}
          hint={currencyLocked ? "The currency can't change once expenses have been added." : undefined}
          error={errors.currency?.message}
          {...register('currency')}
        />
        <TextField
          label="Estimated budget"
          inputMode="decimal"
          placeholder="25000"
          autoComplete="off"
          hint="Optional."
          error={errors.budget?.message}
          {...register('budget')}
        />
      </div>

      <div className="rounded-lg border border-line p-4">
        <SwitchField
          label="Approve participants' expenses"
          description="When on, expenses added by participants wait for the organizer or an admin to approve them before they count."
          {...register('requireExpenseApproval')}
        />
      </div>

      {typeof children === 'function' ? children({ currency }) : children}

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        {mode === 'create' ? (
          <>
            <Button
              variant="secondary"
              disabled={submitting}
              onClick={submitWith(true)}
              fullWidth
              className="sm:w-auto"
            >
              Save as draft
            </Button>
            <Button type="submit" loading={submitting} fullWidth className="sm:w-auto">
              {submitting ? 'Creating…' : 'Create event'}
            </Button>
          </>
        ) : (
          <Button type="submit" loading={submitting} disabled={!isDirty} fullWidth className="sm:w-auto">
            {submitting ? 'Saving…' : 'Save changes'}
          </Button>
        )}
      </div>
    </form>
  )
}
