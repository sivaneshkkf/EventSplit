import { Button } from '@/components/common/Button'
import { Modal } from '@/components/modals/Modal'
import { ShareLink } from '@/features/invitations/ShareLink'
import { formatDateTime } from '@/utils/dates'
import { inviteMessage, inviteUrl } from '@/utils/share'

/**
 * Shows a freshly created invite link (spec §5.4, Method 3). The server
 * returns the raw token only once, so the organizer copies or shares it now;
 * "Get a new link" later replaces it.
 */
export function InviteLinkModal({ open, onClose, eventName, memberName, invitation }) {
  if (!invitation) return null
  const url = inviteUrl(invitation.token)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Invite link for ${memberName}`}
      description="Send it to them. When they open it and sign in, they join as this person."
      footer={
        <Button variant="secondary" onClick={onClose} fullWidth className="sm:w-auto">
          Done
        </Button>
      }
    >
      <ShareLink
        url={url}
        title={`Join ${eventName}`}
        message={inviteMessage(eventName, url)}
        note={`Works once, for ${memberName} only. Expires ${formatDateTime(invitation.expiresAt)}.`}
      />
    </Modal>
  )
}
