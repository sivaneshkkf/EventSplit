import { useRef } from 'react'
import { cn } from '@/utils/cn'
import { ALL_EVENTS_TABS } from './allEventsRules'

/**
 * Events / Summary / Settings: a floating bar with a sliding sun yellow pill,
 * overlapping the header and staying at the top while the page scrolls.
 * Arrow keys move between tabs.
 */
export function AllEventsTabs({ value, onChange, idPrefix }) {
  const listRef = useRef(null)
  const count = ALL_EVENTS_TABS.length
  const index = Math.max(
    0,
    ALL_EVENTS_TABS.findIndex((tab) => tab.key === value),
  )

  function onKeyDown(event) {
    const moves = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: count - 1 - index }
    if (!(event.key in moves)) return
    event.preventDefault()
    const next = (index + moves[event.key] + count) % count
    onChange(ALL_EVENTS_TABS[next].key)
    listRef.current?.querySelectorAll('[role="tab"]')[next]?.focus()
  }

  return (
    // The strip beside the bar lets clicks through to the cards passing under it.
    <div className="pointer-events-none sticky top-[max(0.75rem,env(safe-area-inset-top))] z-20 -mt-7 px-4 sm:px-7">
      <div
        ref={listRef}
        role="tablist"
        aria-label="All Events sections"
        onKeyDown={onKeyDown}
        className="pointer-events-auto relative mx-auto grid max-w-lg grid-cols-4 rounded-2xl bg-card/90 p-1 shadow-lg ring-1 ring-storm-gray/10 backdrop-blur-md"
      >
        <span
          aria-hidden="true"
          className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/4)] rounded-xl bg-sun-yellow shadow-sm transition-transform duration-300 ease-out-soft"
          style={{ transform: `translateX(${index * 100}%)` }}
        />
        {ALL_EVENTS_TABS.map((tab) => {
          const selected = tab.key === value
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              id={`${idPrefix}-tab-${tab.key}`}
              aria-selected={selected}
              aria-controls={`${idPrefix}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.key)}
              className={cn(
                // Icon over label on phones, where four tabs don't fit side by side.
                'relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs transition-colors duration-200 min-[30rem]:min-h-11 min-[30rem]:flex-row min-[30rem]:gap-1.5 min-[30rem]:text-sm',
                selected ? 'font-bold text-storm-gray' : 'font-medium text-ink-muted hover:text-ink',
              )}
            >
              <tab.icon className="size-4 shrink-0" aria-hidden="true" />
              {tab.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
