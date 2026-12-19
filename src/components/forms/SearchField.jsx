import { Search, X } from 'lucide-react'
import { cn } from '@/utils/cn'

/** Search input with a clear button. Controlled: pass value + onChange(value). */
export function SearchField({ value, onChange, label = 'Search', placeholder = 'Search…', className }) {
  return (
    <div className={cn('relative', className)}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
        aria-hidden="true"
      />
      <input
        type="search"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="block min-h-11 w-full rounded-lg border border-line bg-card pr-10 pl-9 text-sm text-ink placeholder:text-ink-muted/70 focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-ink-muted hover:text-ink"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
