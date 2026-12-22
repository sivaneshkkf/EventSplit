import { CalendarDays, ChartPie, LayoutGrid, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { ScenicArt } from '@/components/common/ScenicArt'
import { filterEvents } from '@/features/event-management/eventFilters'
import { eventCounts } from '@/features/reports/reportRules'
import { useCoverUrls, useMyEvents } from '@/hooks/useEvents'
import { cn } from '@/utils/cn'
import { useAllEventsPrefs } from './allEventsPrefs'
import { EventsPanel, SettingsPanel, SummaryPanel } from './AllEventsPanels'

const TABS = [
  { key: 'events', label: 'Events', icon: LayoutGrid },
  { key: 'summary', label: 'Summary', icon: ChartPie },
  { key: 'settings', label: 'Settings', icon: SlidersHorizontal },
]

function canParallax() {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * The header: an animated mountain scene (slow zoom, drifting clouds, a
 * breathing sun, ridges that follow the pointer) under a storm gray wash,
 * the title, the event count and a glass close button. It shrinks once the
 * gallery scrolls.
 */
function AllEventsHeader({ titleId, subtitleId, total, compact, onClose }) {
  const ref = useRef(null)

  function follow(event) {
    const el = ref.current
    if (!el || !canParallax()) return
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--px', (((event.clientX - rect.left) / rect.width - 0.5) * 2).toFixed(3))
    el.style.setProperty('--py', (((event.clientY - rect.top) / rect.height - 0.5) * 2).toFixed(3))
  }

  function settle() {
    ref.current?.style.setProperty('--px', '0')
    ref.current?.style.setProperty('--py', '0')
  }

  return (
    <header
      ref={ref}
      data-surface="dark"
      onPointerMove={follow}
      onPointerLeave={settle}
      className={cn(
        'relative isolate shrink-0 overflow-hidden px-5 text-white transition-[padding] duration-300 ease-out-soft sm:px-7',
        compact ? 'pt-4 pb-10' : 'pt-6 pb-14 sm:pt-8 sm:pb-16',
      )}
    >
      <div className="absolute inset-0 -z-20 animate-ken-burns" aria-hidden="true">
        <ScenicArt seed="eventsplit-all-events" mood="dusk" animated align="center" width={900} className="size-full" />
      </div>
      <div
        className="absolute inset-0 -z-10 bg-linear-to-r from-storm-gray-deep/85 via-storm-gray-deep/40 to-storm-gray-deep/5"
        aria-hidden="true"
      />
      <div className="flex items-start gap-3 sm:gap-4">
        <span
          className={cn(
            'flex shrink-0 items-center justify-center rounded-2xl bg-white/12 text-sun-yellow shadow-lg ring-1 ring-white/25 backdrop-blur-md transition-[width,height] duration-300 ease-out-soft',
            compact ? 'size-10' : 'size-12 sm:size-14',
          )}
        >
          <CalendarDays className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id={titleId}
            className={cn(
              'leading-tight font-extrabold tracking-tight transition-[font-size] duration-300 ease-out-soft',
              compact ? 'text-xl' : 'text-2xl sm:text-3xl',
            )}
          >
            All Events
          </h2>
          <div
            className={cn(
              'grid transition-[grid-template-rows,opacity] duration-300 ease-out-soft',
              compact ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100',
            )}
          >
            <div className="min-h-0 overflow-hidden">
              <p id={subtitleId} className="mt-0.5 text-sm text-pale-sky sm:text-base">
                Your trips, tours and events
              </p>
              {typeof total === 'number' && total > 0 && (
                <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold ring-1 ring-white/20 backdrop-blur-md">
                  <span className="size-1.5 rounded-full bg-sun-yellow" aria-hidden="true" />
                  {total} {total === 1 ? 'event' : 'events'}
                </p>
              )}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mt-1 -mr-1 flex size-11 shrink-0 items-center justify-center rounded-full bg-white/12 text-white ring-1 ring-white/25 backdrop-blur-md transition-[background-color,transform] duration-200 hover:rotate-90 hover:bg-white/25 active:scale-95"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}

/** Events / Summary / Settings: a floating segmented bar with a sliding sun yellow pill. Arrow keys move between tabs. */
function PopupTabs({ value, onChange, idPrefix }) {
  const listRef = useRef(null)
  const index = Math.max(
    0,
    TABS.findIndex((tab) => tab.key === value),
  )

  function onKeyDown(event) {
    const moves = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: TABS.length - 1 - index }
    if (!(event.key in moves)) return
    event.preventDefault()
    const next = (index + moves[event.key] + TABS.length) % TABS.length
    onChange(TABS[next].key)
    listRef.current?.querySelectorAll('[role="tab"]')[next]?.focus()
  }

  return (
    <div className="relative z-10 -mt-7 shrink-0 px-4 sm:px-7">
      <div
        ref={listRef}
        role="tablist"
        aria-label="All Events sections"
        onKeyDown={onKeyDown}
        className="relative mx-auto grid max-w-md grid-cols-3 rounded-2xl bg-card/90 p-1 shadow-lg ring-1 ring-storm-gray/10 backdrop-blur-md"
      >
        <span
          aria-hidden="true"
          className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-xl bg-sun-yellow shadow-sm transition-transform duration-300 ease-out-soft"
          style={{ transform: `translateX(${index * 100}%)` }}
        />
        {TABS.map((tab) => {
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
                'relative flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-sm transition-colors duration-200',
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

/** The popup's content; mounted only while it is open, so it starts fresh each time. */
function AllEventsContent({ titleId, subtitleId, onClose }) {
  const idPrefix = useId().replace(/[^\w-]/g, '')
  const events = useMyEvents()
  const covers = useCoverUrls(events.data?.map((event) => event.cover_image))
  const [prefs, setPrefs] = useAllEventsPrefs()
  const [tab, setTab] = useState('events')
  const [filters, setFilters] = useState({ q: '', status: '' })
  const [compact, setCompact] = useState(false)
  const scrollRef = useRef(null)

  const counts = eventCounts(events.data)
  const visible = filterEvents(events.data, { q: filters.q, status: filters.status, sort: prefs.sort }).filter(
    (event) => filters.status || prefs.includeCompleted || event.status !== 'completed',
  )

  function changeTab(next) {
    setTab(next)
    scrollRef.current?.scrollTo?.({ top: 0 })
  }

  // Shrink the header once the content scrolls; the gap between the two thresholds stops it flickering.
  function onScroll(event) {
    const top = event.currentTarget.scrollTop
    setCompact((current) => (current ? top > 8 : top > 56))
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <AllEventsHeader
        titleId={titleId}
        subtitleId={subtitleId}
        total={events.data?.length}
        compact={compact}
        onClose={onClose}
      />
      <PopupTabs value={tab} onChange={changeTab} idPrefix={idPrefix} />
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-color:var(--color-line-strong)_transparent] [scrollbar-width:thin] px-4 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-7"
      >
        <div
          key={tab}
          role="tabpanel"
          id={`${idPrefix}-panel`}
          aria-labelledby={`${idPrefix}-tab-${tab}`}
          className="animate-fade-in"
        >
          {tab === 'events' && (
            <EventsPanel
              events={events}
              covers={covers}
              visible={visible}
              filters={filters}
              counts={counts}
              onFilter={(patch) => setFilters((current) => ({ ...current, ...patch }))}
              onClear={() => setFilters({ q: '', status: '' })}
            />
          )}
          {tab === 'summary' && (
            <SummaryPanel
              events={events}
              covers={covers}
              onPickStatus={(status) => {
                setFilters({ q: '', status })
                changeTab('events')
              }}
            />
          )}
          {tab === 'settings' && <SettingsPanel prefs={prefs} onChange={setPrefs} />}
        </div>
      </div>
    </div>
  )
}

/**
 * All Events (the popup opened from inside an event): a full-height sheet
 * on phones, a centred window on larger screens, over a blurred backdrop.
 * It holds only the header, the Events / Summary / Settings tabs, search
 * and filters, and the photo gallery. Opening an event closes it and goes
 * to that event's overview. Escape, the close button or a click on the
 * backdrop close it.
 */
export function AllEventsDialog({ open, onClose }) {
  const dialogRef = useRef(null)
  const titleId = useId()
  const subtitleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close()
      else dialog.removeAttribute('open')
    }
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={subtitleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose()
      }}
      className={cn(
        'fixed inset-x-0 top-auto bottom-0 m-0 h-[calc(100dvh-max(0.75rem,env(safe-area-inset-top)))] max-h-none w-full max-w-full overflow-hidden rounded-t-3xl bg-canvas p-0 text-ink shadow-lg',
        'animate-sheet-up backdrop:bg-storm-gray-deep/60 backdrop:backdrop-blur-md',
        'sm:inset-0 sm:m-auto sm:h-[min(54rem,calc(100dvh-3rem))] sm:w-[calc(100%-3rem)] sm:max-w-5xl sm:animate-pop-in sm:rounded-3xl',
      )}
    >
      {open && <AllEventsContent titleId={titleId} subtitleId={subtitleId} onClose={onClose} />}
    </dialog>
  )
}
