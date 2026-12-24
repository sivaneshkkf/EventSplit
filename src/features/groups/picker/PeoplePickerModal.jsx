import { useEffect, useId, useRef, useState } from 'react'
import { Users } from 'lucide-react'
import { Button } from '@/components/common/Button'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { Modal } from '@/components/modals/Modal'
import { useDirectory } from '@/hooks/useGroups'
import { memberKeys } from '@/validations/member.schemas'
import { countLabel, PEOPLE_AT_ONCE, reviewPeople, sameReason } from '../peopleRules'
import { EventSource } from './EventSource'
import { GroupsSource } from './GroupsSource'
import { ManualSource } from './ManualSource'
import { PeopleSource } from './PeopleSource'
import { ReviewStep } from './ReviewStep'

const SOURCES = {
  manual: { label: 'New person', title: 'Add manually' },
  groups: { label: 'Groups', title: 'Select from groups' },
  saved: { label: 'Saved', title: 'Choose saved members' },
  event: { label: 'From an event', title: 'Copy from an existing event' },
}

/** Drops what only the dialog needs. */
function clean(person) {
  const rest = { ...person }
  for (const key of ['issue', 'clash', 'savedAs', 'isNew', 'groupNames', 'typed']) delete rest[key]
  return rest
}

/** Saved members and groups need the directory; it says so when it can't load. */
function DirectoryGate({ query, children }) {
  if (query.isPending) return <SkeletonBlock lines={6} label="Loading your members" />
  if (query.isError) {
    return (
      <ErrorMessage
        title="Couldn't load your members"
        error={query.error}
        onRetry={() => query.refetch()}
        retrying={query.isFetching}
      />
    )
  }
  return children
}

/**
 * Choosing people for an event or a group: by hand, from groups, from saved
 * members, or copied from an existing event. Picks are then reviewed: sure
 * duplicates (same saved member, email or mobile number) are left out, and
 * people who only share a name are for the user to settle.
 *
 * Mount it when it opens. `target` is 'event' or 'group'; `taken` is who is
 * already there. `onConfirm(people, { again })` adds them and may return a
 * promise; false (or a promise of it) keeps the dialog open.
 */
export function PeoplePickerModal({ sources, target = 'event', taken = [], exceptEventId, title, onConfirm, onClose }) {
  const { query, directory } = useDirectory()
  const [source, setSource] = useState(sources[0])
  const [step, setStep] = useState('pick')
  const [event, setEvent] = useState(null)
  const [selected, setSelected] = useState(() => new Map())
  const [edits, setEdits] = useState({})
  const [pending, setPending] = useState(false)
  const [round, setRound] = useState(0) // a fresh form after "Add and enter another"
  const formId = useId()
  const stepRef = useRef(null)
  const settings = { target, taken, saved: directory.people }

  // The button that was focused is gone after a step; keep the keyboard inside the new one.
  const shownStep = useRef(step)
  useEffect(() => {
    if (shownStep.current !== step && stepRef.current) {
      stepRef.current.parentElement.scrollTop = 0
      stepRef.current.focus({ preventScroll: true })
    }
    shownStep.current = step
  }, [step])

  const chosen = [...selected.values()].map((person) => ({ ...person, ...edits[person.id] }))
  const review = reviewPeople(chosen, settings)
  const tooMany = review.people.length > PEOPLE_AT_ONCE

  const picker = {
    count: selected.size,
    isThere: (person) => taken.some((other) => sameReason(person, other)),
    isSelected: (person) => selected.has(person.id),
    toggle: (people, on) =>
      setSelected((now) => {
        const next = new Map(now)
        for (const person of people) {
          if (on) next.set(person.id, person)
          else next.delete(person.id)
        }
        return next
      }),
    clear: () => {
      setSelected(new Map())
      setEdits({})
    },
  }

  async function add(people, { again = false } = {}) {
    setPending(true)
    const done = await onConfirm(people.map(clean), { again })
    setPending(false)
    if (done === false) return
    if (again) setRound((n) => n + 1)
    else onClose()
  }

  function openReview(people) {
    if (people) {
      setSelected((now) => new Map([...now, ...people.map((person) => [person.id, { ...person, typed: true }])]))
    }
    setStep('review')
  }

  /** Back to choosing. Typed people are still in the form, so they leave the list until it's sent again. */
  function goBack() {
    setSelected((now) => new Map([...now].filter(([, person]) => !person.typed)))
    setStep('pick')
  }

  /** One typed person who is surely already there gets the reason next to the field. */
  function checkOne(values) {
    const { skipped } = reviewPeople([{ ...values, id: 'typed' }], settings)
    if (!skipped.length) return {}
    const { other } = skipped[0]
    const byEmail = values.email && memberKeys(values).email === memberKeys(other).email
    const who = other.isSelf ? 'You are' : `${other.displayName} is`
    return byEmail
      ? { email: `${who} already added, with this email.` }
      : { phone: `${who} already added, with this number.` }
  }

  function submitManual(people, options) {
    const result = reviewPeople(people, settings)
    if (selected.size || result.unresolved || result.skipped.length) openReview(people)
    else add(result.people, options)
  }

  const reviewing = step === 'review'
  const heading = reviewing ? 'Review members' : (title ?? SOURCES[source].title)
  const several = sources.length > 1
  const addLabel = `Add ${countLabel(review.people.length)}`

  const footer = reviewing ? (
    <>
      <Button variant="secondary" onClick={goBack} disabled={pending} fullWidth className="sm:w-auto">
        Back
      </Button>
      <Button
        onClick={() => add(review.people)}
        loading={pending}
        disabled={review.unresolved > 0 || review.people.length === 0 || tooMany}
        fullWidth
        className="sm:w-auto"
      >
        {addLabel}
      </Button>
    </>
  ) : source === 'manual' ? (
    <>
      <Button
        type="submit"
        form={formId}
        value="again"
        variant="secondary"
        disabled={pending}
        fullWidth
        className="sm:w-auto"
      >
        Add and enter another
      </Button>
      <Button type="submit" form={formId} value="done" loading={pending} fullWidth className="sm:w-auto">
        Add
      </Button>
    </>
  ) : (
    <>
      <Button variant="secondary" onClick={onClose} disabled={pending} fullWidth className="sm:w-auto">
        Cancel
      </Button>
      {source === 'event' && event ? (
        <Button
          onClick={() => (review.unresolved || review.skipped.length ? openReview() : add(review.people))}
          loading={pending}
          disabled={selected.size === 0 || tooMany}
          fullWidth
          className="sm:w-auto"
        >
          Confirm and Add Members
        </Button>
      ) : (
        (source !== 'event' || selected.size > 0) && (
          <Button onClick={() => openReview()} disabled={selected.size === 0} fullWidth className="sm:w-auto">
            {selected.size ? `Review ${countLabel(selected.size)}` : 'Review members'}
          </Button>
        )
      )}
    </>
  )

  return (
    <Modal open onClose={onClose} size="lg" title={heading} dismissible={!pending} footer={footer}>
      <div ref={stepRef} tabIndex={-1} className="outline-none">
        {tooMany && (
          <p role="alert" className="mb-3 text-sm text-pay">
            Add at most {PEOPLE_AT_ONCE} people at a time.
          </p>
        )}
        {reviewing && (
          <ReviewStep
            review={review}
            edits={edits}
            withChildren={target === 'event'}
            onEdit={(id, patch) => setEdits((now) => ({ ...now, [id]: { ...now[id], ...patch } }))}
            onRemove={(person) => picker.toggle([person], false)}
          />
        )}
        {/* Stays in place while reviewing, so Back finds the form, the search and the open groups as they were. */}
        <div hidden={reviewing}>
          {several && (
            <SegmentedControl
              label="Add from"
              options={sources.map((key) => ({ value: key, label: SOURCES[key].label }))}
              value={source}
              onChange={setSource}
              className="mb-4"
            />
          )}
          {source === 'manual' ? (
            <ManualSource
              key={round}
              formId={formId}
              target={target}
              check={checkOne}
              disabled={pending}
              onSubmit={submitManual}
            />
          ) : source === 'event' ? (
            <EventSource event={event} onEvent={setEvent} exceptEventId={exceptEventId} picker={picker} />
          ) : (
            <DirectoryGate query={query}>
              {source === 'groups' ? (
                <GroupsSource directory={directory} picker={picker} />
              ) : directory.people.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No saved members yet"
                  description="People you add to a group are saved here, ready for the next one."
                  className="border-none"
                />
              ) : (
                <PeopleSource
                  people={directory.people}
                  picker={picker}
                  label="Saved members"
                  placeholder="Search saved members…"
                />
              )}
            </DirectoryGate>
          )}
        </div>
      </div>
    </Modal>
  )
}
