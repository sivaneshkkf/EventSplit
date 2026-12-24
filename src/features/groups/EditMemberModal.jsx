import { useId } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { Modal } from '@/components/modals/Modal'
import { useUpdateSavedMember } from '@/hooks/useGroups'
import { getErrorMessage } from '@/utils/errors'
import { memberKeys } from '@/validations/member.schemas'
import { PersonForm } from './PersonForm'

/** Changes a saved member's details everywhere they're saved. Events they're in keep their own copy. */
export function EditMemberModal({ person, people, onClose }) {
  const formId = useId()
  const update = useUpdateSavedMember()

  function check(values) {
    const mine = memberKeys(values)
    const others = people.filter((other) => other.profileId !== person.profileId)
    const phone = mine.phone && others.find((other) => memberKeys(other).phone === mine.phone)
    const email = mine.email && others.find((other) => memberKeys(other).email === mine.email)
    return {
      ...(phone ? { phone: `${phone.displayName} already has this number.` } : {}),
      ...(email ? { email: `${email.displayName} already has this email.` } : {}),
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit member"
      description="Events they're already in don't change."
      dismissible={!update.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={update.isPending} fullWidth className="sm:w-auto">
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={update.isPending} fullWidth className="sm:w-auto">
            Save changes
          </Button>
        </>
      }
    >
      <PersonForm
        id={formId}
        person={person}
        profile
        check={check}
        disabled={update.isPending}
        onSubmit={(values, photo) =>
          update.mutate(
            { person, values: { ...values, ...photo } },
            {
              onSuccess: () => {
                toast.success(`${values.displayName} was saved.`)
                onClose()
              },
              onError: (error) => toast.error(getErrorMessage(error)),
            },
          )
        }
      />
    </Modal>
  )
}
