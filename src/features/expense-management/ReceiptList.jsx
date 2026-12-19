import { ExternalLink, FileText, Trash2 } from 'lucide-react'
import { Button } from '@/components/common/Button'
import { Skeleton } from '@/components/feedback/Skeleton'
import { useReceiptUrls } from '@/hooks/useExpenses'
import { formatFileSize } from '@/utils/files'

/**
 * Saved receipts, shown through short-lived signed URLs (the bucket is
 * private). Images get a thumbnail; PDFs open in a new tab.
 */
export function ReceiptList({ attachments, canRemove, onRemove, removingId }) {
  const urls = useReceiptUrls(attachments.map((a) => a.storage_path))
  if (!attachments.length) return <p className="text-sm text-ink-muted">No receipts attached.</p>

  return (
    <ul className="grid gap-3 sm:grid-cols-2" aria-label="Receipts">
      {attachments.map((attachment) => {
        const url = urls.data?.[attachment.storage_path]
        const image = attachment.file_type.startsWith('image/')
        return (
          <li key={attachment.id} className="flex items-center gap-3 rounded-lg border border-line p-2">
            <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-canvas">
              {image && url ? (
                <img src={url} alt="" className="size-full object-cover" loading="lazy" />
              ) : urls.isPending && image ? (
                <Skeleton className="size-full" />
              ) : (
                <FileText className="size-6 text-ink-muted" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-ink">{attachment.file_name}</p>
              <p className="text-xs text-ink-muted">{formatFileSize(attachment.file_size)}</p>
              {url ? (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-brand-strong hover:underline"
                >
                  Open <ExternalLink className="size-3" aria-hidden="true" />
                  <span className="sr-only">{attachment.file_name} in a new tab</span>
                </a>
              ) : (
                urls.isError && <p className="text-xs text-pay">Couldn’t load the link.</p>
              )}
            </div>
            {canRemove && (
              <Button
                variant="ghost"
                size="sm"
                icon={Trash2}
                aria-label={`Remove ${attachment.file_name}`}
                loading={removingId === attachment.id}
                onClick={() => onRemove(attachment)}
              />
            )}
          </li>
        )
      })}
    </ul>
  )
}
