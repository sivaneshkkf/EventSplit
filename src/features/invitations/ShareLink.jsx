import { Check, Copy, MessageCircle, Share2 } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { buttonClasses } from '@/components/common/buttonStyles'
import { getErrorMessage } from '@/utils/errors'
import { canWebShare, copyText, webShare, whatsappUrl } from '@/utils/share'

/** A link to pass on: the address with Copy, WhatsApp and the phone's own share sheet. */
export function ShareLink({ url, title, message, note }) {
  const id = useId()
  const [copied, setCopied] = useState(false)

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
      await webShare({ title, text: message, url })
    } catch (error) {
      toast.error(getErrorMessage(error))
    }
  }

  return (
    <>
      <label className="block text-sm font-medium text-ink" htmlFor={id}>
        Link
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          id={id}
          readOnly
          value={url}
          onFocus={(event) => event.target.select()}
          className="block min-h-11 w-full min-w-0 rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
        />
        <Button variant="secondary" icon={copied ? Check : Copy} onClick={copy} aria-label="Copy link">
          <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
        </Button>
      </div>
      {note && <p className="mt-2 text-xs text-ink-muted">{note}</p>}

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
    </>
  )
}
