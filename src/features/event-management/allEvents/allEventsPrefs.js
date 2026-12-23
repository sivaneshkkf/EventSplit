import { useState } from 'react'
import { SORT_OPTIONS } from '@/features/event-management/eventFilters'

const STORAGE_KEY = 'eventsplit.allEvents.prefs'
export const DEFAULT_PREFS = { sort: 'created_desc', includeCompleted: true }

function readPrefs() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (!saved || typeof saved !== 'object') return DEFAULT_PREFS
    return {
      sort: SORT_OPTIONS.some((option) => option.value === saved.sort) ? saved.sort : DEFAULT_PREFS.sort,
      includeCompleted: typeof saved.includeCompleted === 'boolean' ? saved.includeCompleted : true,
    }
  } catch {
    return DEFAULT_PREFS
  }
}

/** The gallery's settings (All Events → Settings): sort order and whether "All" includes completed events. Saved on this device. */
export function useAllEventsPrefs() {
  const [prefs, setPrefs] = useState(readPrefs)

  function update(patch) {
    setPrefs((current) => {
      const next = { ...current, ...patch }
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        // Private mode or full storage: the choice still applies until you leave the page.
      }
      return next
    })
  }

  return [prefs, update]
}
