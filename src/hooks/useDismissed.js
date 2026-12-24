import { useState } from 'react'

function read(key) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

/** What was put away on this device, as a list of tokens: [tokens, setTokens]. */
export function useDismissed(key) {
  const [tokens, setTokens] = useState(() => read(key))
  function save(next) {
    setTokens(next)
    try {
      window.localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // Private mode or full storage: it stays away until the page is closed.
    }
  }
  return [tokens, save]
}
