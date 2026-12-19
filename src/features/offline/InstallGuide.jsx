import { EllipsisVertical, MonitorDown, PlusSquare, Share } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/common/Button'
import { SegmentedControl } from '@/components/forms/SegmentedControl'
import { Modal } from '@/components/modals/Modal'
import { PLATFORM_LABELS } from './platform'

/** An icon as it appears in the browser, inline in a step. */
const Ui = ({ icon: Icon, label }) => (
  <span className="mx-0.5 inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-1.5 py-0.5 align-middle text-xs font-medium text-ink">
    <Icon className="size-3.5" aria-hidden="true" />
    {label}
  </span>
)

/** Step-by-step install instructions per platform. */
const INSTALL_STEPS = {
  ios: {
    note: 'Use Safari (or Chrome or Edge on iOS 16.4 or later). Other apps’ built-in browsers can’t install.',
    steps: [
      <>
        Open EventSplit in <strong>Safari</strong> and sign in.
      </>,
      <>
        Tap <Ui icon={Share} label="Share" /> at the bottom of the screen (on iPad and in Chrome: at the top, next to
        the address).
      </>,
      <>
        Scroll down and tap <Ui icon={PlusSquare} label="Add to Home Screen" />. If you don’t see it, tap{' '}
        <strong>Edit Actions</strong> and add it.
      </>,
      <>
        Keep the name <strong>EventSplit</strong> and tap <strong>Add</strong>.
      </>,
      <>Open EventSplit from your home screen. It runs full screen and works offline.</>,
    ],
  },
  android: {
    note: 'Use Chrome, Edge or Samsung Internet.',
    steps: [
      <>
        Tap the browser <Ui icon={EllipsisVertical} label="Menu" /> at the top right (Samsung Internet: ☰ at the
        bottom).
      </>,
      <>
        Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong> → <strong>Install</strong>).
      </>,
      <>Confirm. EventSplit appears in your app drawer and on the home screen.</>,
    ],
  },
  windows: {
    note: 'Use Microsoft Edge or Google Chrome.',
    steps: [
      <>
        Click the install icon <Ui icon={MonitorDown} label="Install" /> at the right end of the address bar.
      </>,
      <>
        Or open the browser <Ui icon={EllipsisVertical} label="Menu" /> (⋯ in Edge, ⋮ in Chrome) → <strong>Apps</strong>{' '}
        (Edge) or <strong>Cast, save and share</strong> (Chrome) → <strong>Install EventSplit</strong>.
      </>,
      <>
        Click <strong>Install</strong>. EventSplit opens in its own window and is added to the Start menu; you can pin
        it to the taskbar.
      </>,
    ],
  },
  mac: {
    note: 'Use Safari 17 or later, Chrome or Edge.',
    steps: [
      <>
        <strong>Safari:</strong> choose <strong>File → Add to Dock</strong>, then <strong>Add</strong>.
      </>,
      <>
        <strong>Chrome or Edge:</strong> click the install icon <Ui icon={MonitorDown} label="Install" /> in the address
        bar, then <strong>Install</strong>.
      </>,
      <>EventSplit opens in its own window and appears in Launchpad and the Dock.</>,
    ],
  },
}

export function InstallSteps({ os }) {
  const guide = INSTALL_STEPS[os] ?? INSTALL_STEPS.android
  return (
    <div>
      <ol className="space-y-3">
        {guide.steps.map((step, index) => (
          <li key={index} className="flex gap-3 text-sm text-ink">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand/10 text-xs font-semibold text-brand-strong">
              {index + 1}
            </span>
            <span className="min-w-0 pt-0.5 leading-relaxed">{step}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs text-ink-muted">{guide.note}</p>
    </div>
  )
}

const TABS = ['android', 'ios', 'windows', 'mac'].map((value) => ({
  value,
  label: value === 'ios' ? 'iPhone/iPad' : PLATFORM_LABELS[value],
}))

/** Instructions for every platform, starting with this device's. */
export function InstallGuideModal({ open, onClose, os }) {
  const [tab, setTab] = useState(INSTALL_STEPS[os] ? os : 'android')
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Install EventSplit"
      description="Add it to your home screen or desktop. It opens like an app and works offline."
      footer={
        <Button onClick={onClose} fullWidth className="sm:w-auto">
          Done
        </Button>
      }
    >
      <SegmentedControl label="Device" options={TABS} value={tab} onChange={setTab} className="mb-5" />
      <InstallSteps os={tab} />
    </Modal>
  )
}
