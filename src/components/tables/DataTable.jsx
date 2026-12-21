import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { cn } from '@/utils/cn'

/**
 * Responsive data table. From `lg` up it is a real <table> that scrolls inside
 * its own container; on phones and tablets (beside the event sidebar) each row
 * becomes a card (mobile-first spec §13: card-based records; wide
 * tables never make the page scroll sideways).
 *
 * columns: [{ key, header, render?(row), align?: 'left' | 'right', className? }]
 * Amount columns should use align: 'right' (they get tabular-nums).
 */
export function DataTable({
  columns,
  rows,
  rowKey = (row) => row.id,
  caption,
  loading = false,
  error,
  onRetry,
  empty = { title: 'Nothing here yet' },
  renderMobileCard,
  onRowClick,
  className,
}) {
  if (loading)
    return (
      <SkeletonBlock
        lines={4}
        label={`Loading ${caption ?? 'rows'}`}
        className="rounded-xl border border-line bg-card p-4"
      />
    )
  if (error) return <ErrorMessage title={`Couldn't load ${caption ?? 'this list'}`} error={error} onRetry={onRetry} />
  if (!rows?.length) return <EmptyState title={empty.title} description={empty.description} action={empty.action} />

  const cellValue = (column, row) => (column.render ? column.render(row) : row[column.key])

  return (
    <div className={className}>
      <div data-print="table" className="hidden overflow-x-auto rounded-xl border border-line bg-card lg:block">
        <table className="w-full text-left text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="border-b border-line bg-canvas text-xs font-medium tracking-wide text-ink-muted uppercase">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn('px-4 py-3 whitespace-nowrap', column.align === 'right' && 'text-right')}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                className={cn(onRowClick && 'cursor-pointer hover:bg-canvas')}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cn(
                      'px-4 py-3 text-ink',
                      column.align === 'right' && 'text-right tabular-nums',
                      column.className,
                    )}
                  >
                    {cellValue(column, row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul data-print="hide" className="space-y-3 lg:hidden" aria-label={caption}>
        {rows.map((row) => (
          <li key={rowKey(row)}>
            {renderMobileCard ? (
              renderMobileCard(row)
            ) : (
              <dl className="space-y-2 rounded-xl border border-line bg-card p-4 text-sm">
                {columns.map((column) => (
                  <div key={column.key} className="flex items-start justify-between gap-4">
                    <dt className="shrink-0 text-ink-muted">{column.header}</dt>
                    <dd
                      className={cn(
                        'min-w-0 text-right break-words text-ink',
                        column.align === 'right' && 'tabular-nums',
                      )}
                    >
                      {cellValue(column, row)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
