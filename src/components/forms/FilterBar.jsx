import { SlidersHorizontal, X } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/common/Button'
import { cn } from '@/utils/cn'

/**
 * A list's search box and a "Filters" button. The filters themselves stay
 * folded away until the button is pressed. The button shows how many filters
 * are on, so a filtered list is never a surprise. When filters are on, the
 * panel has "Clear filters". The panel starts open only if filters are
 * already on when the list opens (e.g. from a link).
 *
 * search: the SearchField (optional). activeCount: how many filters are on.
 * onClear: resets them. children: the filter fields (none: no Filters
 * button). extra: controls after the button, such as a view switch; with
 * one, the search box gets its own line on phones.
 */
export function FilterBar({ search, activeCount = 0, onClear, label = 'Filters', extra, className, children }) {
  const [open, setOpen] = useState(activeCount > 0)
  const panelId = useId()
  const hasFilters = Boolean(children)
  return (
    <div className={cn('space-y-3', className)} data-print="hide">
      <div className="flex flex-wrap items-center gap-2">
        {search && <div className={cn('min-w-0', extra ? 'grow basis-full sm:basis-0' : 'flex-1')}>{search}</div>}
        {hasFilters && (
          <Button
            variant="secondary"
            icon={SlidersHorizontal}
            aria-expanded={open}
            aria-label={activeCount > 0 ? `Filters (${activeCount} on)` : undefined}
            aria-controls={panelId}
            onClick={() => setOpen((value) => !value)}
            className={cn(!search && !extra && 'ml-auto', open && 'ring-2 ring-brand/40')}
          >
            Filters
            {activeCount > 0 && (
              <span
                aria-hidden="true"
                className="min-w-5 rounded-full bg-brand-strong px-1.5 text-xs leading-5 text-white tabular-nums"
              >
                {activeCount}
              </span>
            )}
          </Button>
        )}
        {extra && <div className="ml-auto shrink-0">{extra}</div>}
      </div>
      {hasFilters && (
        <div
          id={panelId}
          role="group"
          aria-label={label}
          hidden={!open}
          className="space-y-3 rounded-xl border border-line bg-card p-3 sm:p-4"
        >
          {children}
          {activeCount > 0 && onClear && (
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" icon={X} onClick={onClear}>
                Clear filters
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
