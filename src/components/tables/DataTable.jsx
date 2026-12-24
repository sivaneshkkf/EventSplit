import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { SkeletonBlock } from '@/components/feedback/Skeleton'
import { cn } from '@/utils/cn'

// Columns follow the table's own width (container queries), not the
// screen's, so a table beside the sidebar or inside a card still fits:
// xs ≥ 320px, sm ≥ 384px, md ≥ 512px, lg ≥ 672px, xl ≥ 896px of table. Content inside a
// cell that stands in for a hidden column uses the same steps (@xs:, @sm:, @lg:,
// @2xl:, @4xl:). Static class names, so Tailwind sees them.
const HIDE_BELOW = {
  xs: 'hidden @xs:table-cell',
  sm: 'hidden @sm:table-cell',
  md: 'hidden @lg:table-cell',
  lg: 'hidden @2xl:table-cell',
  xl: 'hidden @4xl:table-cell',
}
const HIDE_FROM = { xs: '@xs:hidden', sm: '@sm:hidden', md: '@lg:hidden', lg: '@2xl:hidden', xl: '@4xl:hidden' }

/**
 * A table at every screen size. When the table is narrow the less important
 * columns drop out (`hideBelow`) and a cell can carry their details instead
 * (a column with `hideFrom` shows only below that width), so the page never
 * scrolls sideways; anything still too wide scrolls inside the table.
 *
 * columns: [{ key, header, render?(row), align?: 'left' | 'right', className?,
 *             hideBelow?: 'xs' | 'sm' | 'md' | 'lg' | 'xl', hideFrom?: same }]
 * Amount columns should use align: 'right' (they get tabular-nums and don't wrap).
 * `rowClassName(row)` adds classes to a row (e.g. to mark your own).
 * `grid` draws lines between the columns and tightens the cells on phones, for
 * a table that keeps several columns there.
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
  onRowClick,
  rowClassName,
  grid = false,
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
  if (!rows?.length)
    return empty ? <EmptyState title={empty.title} description={empty.description} action={empty.action} /> : null

  const cellValue = (column, row) => (column.render ? column.render(row) : row[column.key])
  const visibility = (column) =>
    cn(column.hideBelow && HIDE_BELOW[column.hideBelow], column.hideFrom && HIDE_FROM[column.hideFrom])

  const cell = grid
    ? 'border-l border-line px-1.5 first:border-l-0 first:pl-3 @sm:px-2.5 @2xl:px-4'
    : 'px-2.5 @2xl:px-4'

  return (
    <div
      data-print="table"
      className={cn('@container relative overflow-x-auto rounded-xl border border-line bg-card', className)}
    >
      <table className="w-full text-left text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead
          className={cn(
            'border-b border-line bg-canvas font-medium text-ink-muted uppercase',
            grid ? 'text-[11px] @sm:text-xs @sm:tracking-wide' : 'text-xs tracking-wide',
          )}
        >
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  'py-2.5 whitespace-nowrap @2xl:py-3',
                  cell,
                  column.align === 'right' && 'text-right',
                  visibility(column),
                )}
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
              className={cn(onRowClick && 'cursor-pointer hover:bg-canvas', rowClassName?.(row))}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn(
                    'py-2.5 align-middle text-ink @2xl:py-3',
                    cell,
                    column.align === 'right' && 'text-right whitespace-nowrap tabular-nums',
                    visibility(column),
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
  )
}

/** Keeps clicks on a cell's own buttons and menus from also clicking the row. */
export function CellActions({ className, children }) {
  return (
    <div className={cn('inline-flex items-center justify-end gap-1', className)} onClick={(e) => e.stopPropagation()}>
      {children}
    </div>
  )
}
