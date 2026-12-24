import { Baby } from 'lucide-react'
import { cn } from '@/utils/cn'

/**
 * A small on/off button marking one person in a list as a child. Where the row
 * (a flex-wrap line inside an @container) is narrow, it takes a line of its own
 * under the name, so the name keeps its room.
 */
export function ChildToggle({ name, checked, onChange, disabled }) {
  return (
    <span className="order-last w-full pb-1 pl-12 @[22rem]:order-none @[22rem]:w-auto @[22rem]:p-0">
      <button
        type="button"
        aria-pressed={Boolean(checked)}
        aria-label={`${name} is a child`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'flex min-h-9 shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
          checked
            ? 'border-storm-gray bg-storm-gray text-white'
            : 'border-line bg-card text-ink-muted hover:border-line-strong hover:text-ink',
        )}
      >
        <Baby className="size-3.5" aria-hidden="true" />
        Child
      </button>
    </span>
  )
}
