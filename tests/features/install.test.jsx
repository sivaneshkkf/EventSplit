import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { detectPlatform } from '@/features/offline/platform'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const UA = {
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  samsung:
    'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36',
  windowsEdge:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
  windowsFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneInstagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  macChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
}

function device(userAgent, maxTouchPoints = 0) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
  // jsdom has no maxTouchPoints; define it for this test.
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, get: () => maxTouchPoints })
}

/** A fresh install-prompt module per test: the browser's prompt is page-wide state. */
async function renderSection() {
  vi.resetModules()
  const { captureInstallPrompt } = await import('@/features/offline/installPrompt')
  const { InstallSection } = await import('@/features/offline/InstallSection')
  const { toast } = await import('sonner')
  captureInstallPrompt()
  render(<InstallSection />)
  return { toast }
}

function offerInstall(outcome = 'accepted') {
  const event = new Event('beforeinstallprompt')
  event.prompt = vi.fn().mockResolvedValue(undefined)
  event.userChoice = Promise.resolve({ outcome })
  act(() => window.dispatchEvent(event))
  return event
}

afterEach(() => vi.restoreAllMocks())

describe('detectPlatform', () => {
  it.each([
    ['androidChrome', 0, 'android', 'chrome'],
    ['samsung', 0, 'android', 'samsung'],
    ['windowsEdge', 0, 'windows', 'edge'],
    ['windowsFirefox', 0, 'windows', 'firefox'],
    ['iphoneSafari', 5, 'ios', 'safari'],
    ['iphoneInstagram', 5, 'ios', 'other'],
    ['ipad', 5, 'ios', 'safari'],
    ['macChrome', 0, 'mac', 'chrome'],
  ])('%s → %s / %s', (name, touch, os, browser) => {
    expect(detectPlatform({ userAgent: UA[name], maxTouchPoints: touch })).toEqual({ os, browser })
  })
})

describe('Install on this device (Settings → App)', () => {
  it('Android: Install app opens the browser’s own install dialog', async () => {
    device(UA.androidChrome)
    const { toast } = await renderSection()
    const prompt = offerInstall('accepted')
    expect(screen.getByText(/Android/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Install app' }))
    expect(prompt.prompt).toHaveBeenCalledOnce()
    expect(toast.success).toHaveBeenCalledWith('EventSplit is installed. Open it from your home screen and app drawer.')
  })

  it('Windows: Install app opens the browser’s dialog, or the Windows steps if the browser hasn’t offered it', async () => {
    device(UA.windowsEdge)
    await renderSection()
    expect(screen.getByText(/Start menu/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Install app' }))
    const dialog = await screen.findByRole('dialog', { name: 'Install EventSplit' })
    expect(within(dialog).getByRole('radio', { name: 'Windows' })).toBeChecked()
    expect(within(dialog).getByText(/at the right end of the address bar/)).toBeInTheDocument()

    const prompt = offerInstall()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }))
    await userEvent.click(screen.getByRole('button', { name: 'Install app' }))
    expect(prompt.prompt).toHaveBeenCalledOnce()
  })

  it('iPhone: no button (Apple allows none), the steps instead', async () => {
    device(UA.iphoneSafari, 5)
    await renderSection()
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument()
    expect(screen.getByText(/Apple doesn’t allow an install button/)).toBeInTheDocument()
    const steps = screen.getByRole('list')
    expect(within(steps).getAllByRole('listitem')).toHaveLength(5)
    expect(within(steps).getByText('Add to Home Screen')).toBeInTheDocument()
  })

  it('iPhone in another app’s browser: open Safari first', async () => {
    device(UA.iphoneInstagram, 5)
    await renderSection()
    expect(screen.getByText(/Open this page in Safari first/)).toBeInTheDocument()
  })

  it('Firefox on Windows: says to use Edge or Chrome', async () => {
    device(UA.windowsFirefox)
    await renderSection()
    expect(screen.getByText(/Firefox can’t install apps/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument()
  })

  it('shows the steps for another device', async () => {
    device(UA.windowsEdge)
    await renderSection()
    await userEvent.click(screen.getByRole('button', { name: 'Install on another device' }))
    const dialog = await screen.findByRole('dialog', { name: 'Install EventSplit' })
    await userEvent.click(within(dialog).getByRole('radio', { name: 'iPhone/iPad' }))
    expect(within(dialog).getByText('Add to Home Screen')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Android' }))
    expect(within(dialog).getByText(/app drawer/)).toBeInTheDocument()
  })

  it('says when it is already installed', async () => {
    device(UA.androidChrome)
    await renderSection()
    act(() => window.dispatchEvent(new Event('appinstalled')))
    expect(screen.getByText('Installed')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument()
  })
})
