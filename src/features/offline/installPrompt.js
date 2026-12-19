import { useSyncExternalStore } from 'react'

/**
 * The browser's install prompt (spec §16). Chrome, Edge and Android fire
 * `beforeinstallprompt` once, possibly before React mounts, so it is caught
 * from main.jsx and kept here until the user asks to install. Safari has no
 * prompt: there, people use Share → Add to Home Screen (the steps are in Settings → App).
 */
let deferred = null
let installed = false
const listeners = new Set()
const emit = () => listeners.forEach((listener) => listener())

export function captureInstallPrompt() {
  if (typeof window === 'undefined') return
  installed = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferred = event
    emit()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    installed = true
    emit()
  })
}

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const snapshot = () => (installed ? 'installed' : deferred ? 'available' : 'unavailable')

/** { state: 'available' | 'installed' | 'unavailable', install(): Promise<'accepted' | 'dismissed' | null> } */
export function useInstallPrompt() {
  const state = useSyncExternalStore(subscribe, snapshot, () => 'unavailable')
  async function install() {
    if (!deferred) return null
    const prompt = deferred
    deferred = null
    emit()
    await prompt.prompt()
    const { outcome } = await prompt.userChoice
    return outcome
  }
  return { state, install }
}
