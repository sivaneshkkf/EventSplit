import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarDays, UserPlus, UsersRound, X } from 'lucide-react'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Avatar } from '@/components/common/Avatar'
import { Button } from '@/components/common/Button'
import { ImageField } from '@/components/forms/ImageField'
import { TextareaField } from '@/components/forms/TextareaField'
import { TextField } from '@/components/forms/TextField'
import { Modal } from '@/components/modals/Modal'
import { useCreateGroup, useUpdateGroup } from '@/hooks/useGroups'
import { validateCoverFile } from '@/services/event.service'
import { getErrorMessage } from '@/utils/errors'
import { groupSchema } from '@/validations/group.schemas'
import { DEFAULT_GROUP_ICON, GROUP_ICONS } from './groupIcons'
import { contactLine, countLabel } from './peopleRules'
import { PeoplePickerModal } from './picker/PeoplePickerModal'

const ADD_FROM = [
  { source: 'manual', label: 'New person', icon: UserPlus },
  { source: 'saved', label: 'Saved members', icon: UsersRound },
  { source: 'event', label: 'From an event', icon: CalendarDays },
]

/** The icon shown on the group's card. */
function IconPicker({ value, onChange, disabled }) {
  const name = useId()
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium text-ink">Icon</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2">
        {Object.entries(GROUP_ICONS).map(([key, { label, icon: Icon }]) => (
          <label
            key={key}
            title={label}
            className="flex aspect-square max-h-14 w-full cursor-pointer items-center justify-center rounded-xl border border-line bg-card text-ink-muted transition-[background-color,border-color,color,transform] duration-150 hover:border-line-strong hover:text-ink has-checked:border-sun-yellow has-checked:bg-sun-yellow has-checked:text-storm-gray has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-storm-gray"
          >
            <input
              type="radio"
              name={name}
              value={key}
              aria-label={label}
              checked={value === key}
              onChange={() => onChange(key)}
              className="sr-only"
            />
            <Icon className="size-5" aria-hidden="true" />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Who the new group starts with. */
function StartingMembers({ people, onAdd, onRemove, disabled }) {
  return (
    <section aria-labelledby="new-group-members" className="space-y-3 border-t border-line pt-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="new-group-members" className="text-sm font-medium text-ink">
          Members
        </h3>
        <p className="text-xs text-ink-muted" aria-live="polite">
          {people.length ? countLabel(people.length) : 'You can also add them later'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {ADD_FROM.map(({ source, label, icon }) => (
          <Button
            key={source}
            variant="secondary"
            size="sm"
            icon={icon}
            disabled={disabled}
            onClick={() => onAdd(source)}
          >
            {label}
          </Button>
        ))}
      </div>
      {people.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2" aria-label="Members of the new group">
          {people.map((person) => (
            <li
              key={person.id}
              className="flex min-w-0 animate-fade-in items-center gap-3 rounded-xl border border-line py-1 pr-1 pl-3"
            >
              <Avatar name={person.displayName} src={person.avatarUrl} size="sm" className="bg-pale-sky!" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink">{person.displayName}</span>
                {contactLine(person) && (
                  <span className="block truncate text-xs text-ink-muted">{contactLine(person)}</span>
                )}
              </span>
              <button
                type="button"
                aria-label={`Remove ${person.displayName}`}
                disabled={disabled}
                onClick={() => onRemove(person)}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * Creates a group (name, description, icon, cover photo and its first
 * members, saved together) or edits one's details. Mount it when it opens.
 * `groups` are the others, so a name already taken is caught here.
 */
export function GroupFormModal({ group, groups = [], onClose, onCreated }) {
  const editing = Boolean(group)
  const formId = useId()
  const createGroup = useCreateGroup()
  const updateGroup = useUpdateGroup()
  const pending = createGroup.isPending || updateGroup.isPending
  // One id per form: a retried submit returns the same group.
  const [requestId] = useState(() => crypto.randomUUID())
  const [icon, setIcon] = useState(group?.icon ?? DEFAULT_GROUP_ICON)
  const [cover, setCover] = useState({ file: null, removed: false, error: null })
  const [people, setPeople] = useState([])
  const [adding, setAdding] = useState(null) // which source the picker opens on
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(groupSchema),
    defaultValues: { name: group?.name ?? '', description: group?.description ?? '' },
  })

  function onSubmit(values) {
    const taken = groups.some(
      (other) => other.id !== group?.id && other.name.toLowerCase() === values.name.toLowerCase(),
    )
    if (taken) {
      setError('name', { message: `You already have a group called “${values.name}”.` }, { shouldFocus: true })
      return
    }
    const onError = (error) => toast.error(getErrorMessage(error))
    if (editing) {
      updateGroup.mutate(
        { group, values: { ...values, icon, coverFile: cover.file, coverRemoved: cover.removed } },
        {
          onSuccess: () => {
            toast.success('Group saved.')
            onClose()
          },
          onError,
        },
      )
      return
    }
    createGroup.mutate(
      { ...values, icon, coverFile: cover.file, people, requestId },
      {
        onSuccess: (created) => {
          toast.success(`${created.name} was created.`)
          onClose()
          onCreated?.(created)
        },
        onError,
      },
    )
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        size="lg"
        title={editing ? 'Edit group' : 'Create group'}
        description={editing ? undefined : 'Friends, family, the office: people you add to events together.'}
        dismissible={!pending}
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={pending} fullWidth className="sm:w-auto">
              Cancel
            </Button>
            <Button type="submit" form={formId} loading={pending} fullWidth className="sm:w-auto">
              {editing ? 'Save changes' : 'Create group'}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          <TextField
            label="Group name"
            required
            autoComplete="off"
            maxLength={60}
            placeholder="College friends"
            error={errors.name?.message}
            {...register('name')}
          />
          <TextareaField
            label="Description"
            rows={2}
            maxLength={300}
            hint="Optional"
            error={errors.description?.message}
            {...register('description')}
          />
          <IconPicker value={icon} onChange={setIcon} disabled={pending} />
          <ImageField
            label="Cover image"
            hint="Optional. JPEG, PNG or WebP, up to 5 MB."
            file={cover.file}
            currentUrl={cover.removed ? null : group?.coverUrl}
            error={cover.error}
            disabled={pending}
            onChange={(file) => {
              const error = validateCoverFile(file)
              setCover((now) => (error ? { ...now, error } : { file, removed: false, error: null }))
            }}
            onRemove={() => setCover({ file: null, removed: true, error: null })}
          />
          {!editing && (
            <StartingMembers
              people={people}
              disabled={pending}
              onAdd={setAdding}
              onRemove={(person) => setPeople((now) => now.filter((other) => other.id !== person.id))}
            />
          )}
        </form>
      </Modal>
      {adding && (
        <PeoplePickerModal
          sources={[adding]}
          target="group"
          taken={people}
          onConfirm={(added) => setPeople((now) => [...now, ...added])}
          onClose={() => setAdding(null)}
        />
      )}
    </>
  )
}
