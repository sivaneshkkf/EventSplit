import { useEffect } from 'react'
import { toast } from 'sonner'
import { useRegisterSW } from 'virtual:pwa-register/react'

const HOUR = 60 * 60 * 1000

/**
 * Registers the service worker and says when a new version is ready
 * (spec §16, "Update notification"). The new version waits until the user
 * chooses Reload, so nobody loses a half-filled form. Renders nothing.
 */
export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Long-lived installed apps check for a new version every hour.
      if (registration) setInterval(() => navigator.onLine && registration.update(), HOUR)
    },
  })

  useEffect(() => {
    if (!offlineReady) return
    toast.success('EventSplit is ready to work offline.')
    setOfflineReady(false)
  }, [offlineReady, setOfflineReady])

  useEffect(() => {
    if (!needRefresh) return
    toast('A new version of EventSplit is available.', {
      id: 'pwa-update',
      duration: Infinity,
      description: 'Reload to use it. Anything you are typing now will be lost, so finish first.',
      action: { label: 'Reload', onClick: () => updateServiceWorker(true) },
      cancel: { label: 'Later', onClick: () => setNeedRefresh(false) },
    })
  }, [needRefresh, setNeedRefresh, updateServiceWorker])

  return null
}
