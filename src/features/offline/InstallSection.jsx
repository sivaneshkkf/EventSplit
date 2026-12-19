import { CircleCheck, Download, Monitor, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { InstallGuideModal, InstallSteps } from './InstallGuide'
import { useInstallPrompt } from './installPrompt'
import { detectPlatform, PLATFORM_LABELS } from './platform'

const WHERE = {
  android: 'your home screen and app drawer',
  ios: 'your home screen',
  windows: 'the Start menu, and you can pin it to the taskbar',
  mac: 'the Dock and Launchpad',
}

/**
 * Install EventSplit (spec §16). Android, Windows and Mac (Chrome, Edge,
 * Samsung Internet) get a real install button: it opens the browser's own
 * install dialog. Browsers only allow that once they offer it; until then, and
 * on iPhone, where Apple allows no install button, the steps are shown instead.
 */
export function InstallSection() {
  const installer = useInstallPrompt()
  const [{ os, browser }] = useState(() => detectPlatform())
  const [guideOpen, setGuideOpen] = useState(false)
  const mobile = os === 'ios' || os === 'android'
  const Icon = mobile ? Smartphone : Monitor
  const where = WHERE[os] ?? 'your device'
  const iosWrongBrowser = os === 'ios' && !['safari', 'chrome', 'edge'].includes(browser)
  const cantInstallHere = browser === 'firefox' && os !== 'android'

  async function install() {
    if (installer.state !== 'available') {
      setGuideOpen(true)
      return
    }
    const outcome = await installer.install()
    if (outcome === 'accepted') toast.success(`EventSplit is installed. Open it from ${where}.`)
  }

  let description
  if (installer.state === 'installed') description = `EventSplit is installed. Open it from ${where}.`
  else if (os === 'ios') {
    description = iosWrongBrowser
      ? 'Open this page in Safari first: other apps’ browsers can’t add it to the home screen. Then:'
      : 'Apple doesn’t allow an install button on iPhone and iPad. Add EventSplit to your home screen in five steps:'
  } else if (cantInstallHere)
    description = 'Firefox can’t install apps. Open EventSplit in Edge or Chrome to install it.'
  else if (installer.state === 'available') {
    description = `Adds EventSplit to ${where}. It opens in its own window, starts faster and works offline.`
  } else {
    description = `Adds EventSplit to ${where}. If your browser doesn’t open its install dialog, Install app shows the steps.`
  }

  return (
    <section aria-labelledby="install-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 gap-3">
          <Icon className="mt-0.5 size-5 shrink-0 text-ink-muted" aria-hidden="true" />
          <div className="min-w-0">
            <p id="install-title" className="text-sm font-medium text-ink">
              Install on this device
              {PLATFORM_LABELS[os] && <span className="font-normal text-ink-muted"> · {PLATFORM_LABELS[os]}</span>}
            </p>
            <p className="mt-0.5 text-sm text-ink-muted">{description}</p>
          </div>
        </div>
        {installer.state === 'installed' ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-ink">
            <CircleCheck className="size-4 text-receive" aria-hidden="true" />
            Installed
          </span>
        ) : os !== 'ios' && !cantInstallHere ? (
          <Button icon={Download} onClick={install} className="shrink-0">
            Install app
          </Button>
        ) : null}
      </div>

      {os === 'ios' && installer.state !== 'installed' && (
        <div className="mt-4 rounded-lg border border-line bg-canvas p-4 sm:ml-8">
          <InstallSteps os="ios" />
        </div>
      )}

      <Button variant="ghost" size="sm" onClick={() => setGuideOpen(true)} className="mt-2 sm:ml-5">
        Install on another device
      </Button>

      <InstallGuideModal key={String(guideOpen)} open={guideOpen} onClose={() => setGuideOpen(false)} os={os} />
    </section>
  )
}
