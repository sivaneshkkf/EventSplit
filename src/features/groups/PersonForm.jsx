import { zodResolver } from '@hookform/resolvers/zod'
import { Camera, Trash2 } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Avatar } from '@/components/common/Avatar'
import { Button } from '@/components/common/Button'
import { SwitchField } from '@/components/forms/SwitchField'
import { TextareaField } from '@/components/forms/TextareaField'
import { TextField } from '@/components/forms/TextField'
import { validateCoverFile } from '@/services/event.service'
import { PERSON_DEFAULTS, personSchema } from '@/validations/group.schemas'

/** A round photo with "Add photo" beside it; initials until there is one. */
function PhotoField({ name, file, currentUrl, error, onPick, onRemove, disabled }) {
  const id = useId()
  const inputRef = useRef(null)
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])
  const shown = preview ?? currentUrl

  return (
    <div>
      <div className="flex items-center gap-4">
        <Avatar key={shown ?? 'none'} name={name} src={shown} className="size-16! bg-pale-sky! text-xl!" />
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Photo"
            aria-describedby={error ? `${id}-error` : undefined}
            disabled={disabled}
            className="sr-only"
            onChange={(event) => {
              const picked = event.target.files?.[0]
              // Reset so picking the same file again still fires a change.
              event.target.value = ''
              if (picked) onPick(picked)
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            icon={Camera}
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            {shown ? 'Change photo' : 'Add photo'}
          </Button>
          {shown && (
            <Button variant="ghost" size="sm" icon={Trash2} disabled={disabled} onClick={onRemove}>
              Remove
            </Button>
          )}
        </div>
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-pay">
          {error}
        </p>
      )}
    </div>
  )
}

/**
 * One person's details. `profile` adds a photo and notes (a saved member);
 * `offerSave` adds "Save for next time" (someone typed into an event). The
 * buttons live outside, tied to it by `id`. `check(values)` may return
 * { field: message } after the field rules pass.
 * onSubmit(values, { photoFile, photoRemoved, submitter }).
 */
export function PersonForm({ id, person, profile = false, offerSave = false, check, disabled = false, onSubmit }) {
  const [photo, setPhoto] = useState({ file: null, removed: false, error: null })
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(personSchema),
    defaultValues: person
      ? { displayName: person.displayName, phone: person.phone, email: person.email, notes: person.notes }
      : PERSON_DEFAULTS,
  })
  const name = useWatch({ control, name: 'displayName' })

  function submit(values, event) {
    const problems = check?.(values) ?? {}
    const fields = Object.entries(problems)
    if (fields.length) {
      for (const [field, message] of fields) setError(field, { message })
      return
    }
    onSubmit(values, {
      photoFile: photo.file,
      photoRemoved: photo.removed,
      submitter: event?.nativeEvent?.submitter?.value,
    })
  }

  return (
    <form id={id} onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
      {profile && (
        <PhotoField
          name={name}
          file={photo.file}
          currentUrl={photo.removed ? null : person?.avatarUrl}
          error={photo.error}
          disabled={disabled}
          onPick={(file) => {
            const error = validateCoverFile(file)
            setPhoto((now) => (error ? { ...now, error } : { file, removed: false, error: null }))
          }}
          onRemove={() => setPhoto({ file: null, removed: true, error: null })}
        />
      )}
      <TextField
        label="Full name"
        required
        autoComplete="off"
        maxLength={80}
        placeholder="Priya Sharma"
        error={errors.displayName?.message}
        {...register('displayName')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Mobile number"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder="+91 98765 43210"
          hint="Optional"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="off"
          placeholder="priya@example.com"
          hint="Optional"
          error={errors.email?.message}
          {...register('email')}
        />
      </div>
      {profile && (
        <TextareaField
          label="Notes"
          rows={2}
          maxLength={500}
          hint="Optional, only you see them. They aren't copied into events."
          error={errors.notes?.message}
          {...register('notes')}
        />
      )}
      {offerSave && (
        <div className="rounded-lg border border-line p-4">
          <SwitchField
            label="Save for next time"
            description="Keeps them in your saved members, so you can add them to groups and other events."
            {...register('save')}
          />
        </div>
      )}
    </form>
  )
}
