import { Check, Copy, MessageCircle, Share2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { buttonClasses } from '@/components/common/buttonStyles'
import { Modal } from '@/components/modals/Modal'
import { formatDateTime } from '@/utils/dates'
import { getErrorMessage } from '@/utils/errors'
import { canWebShare, copyText, inviteMessage, inviteUrl, webShare, whatsappUrl } from '@/utils/share'

/**
 * Shows a freshly created invite link (spec §5.4, Method 3). The server
 * returns the raw token only once, so the organizer copies or shares it now;
 * "Get a new link" later replaces it.
 */
export function InviteLinkModal({ open, onClose, eventName, memberName, invitation }) {
  const [copied, setCopied] = useState(false)
  if (!invitation) return null
  const url = inviteUrl(invitation.token)
  const message = inviteMessage(eventName, url)

  async function copy() {
    try {
      await copyText(url)
      setCopied(true)
      toast.success('Link copied.')
    } catch (error) {
      toast.error(getErrorMessage(error))
    }
  }

  async function share() {
    try {
      await webShare({ title: `Join ${eventName}`, text: message, url })
    } catch (error) {
      toast.error(getErrorMessage(error))
    }
  }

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
      <label className="block text-sm font-medium text-ink" htmlFor="invite-link">
        Link
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="invite-link"
          readOnly
          value={url}
          onFocus={(event) => event.target.select()}
          className="block min-h-11 w-full min-w-0 rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
        />
        <Button variant="secondary" icon={copied ? Check : Copy} onClick={copy} aria-label="Copy link">
          <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
        </Button>
      </div>
      <p className="mt-2 text-xs text-ink-muted">
        Works once, for {memberName} only. Expires {formatDateTime(invitation.expiresAt)}.
      </p>

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <a
          href={whatsappUrl(message)}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses({ variant: 'secondary', fullWidth: true })}
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          Send on WhatsApp
        </a>
        {canWebShare() && (
          <Button variant="secondary" icon={Share2} onClick={share} fullWidth>
            Share…
          </Button>
        )}
      </div>
    </Modal>
  )
}
