import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  afterSignInPath,
  forgetInvite,
  inviteLinkFrom,
  invitePath,
  pendingInvite,
  pendingInviteLink,
  rememberInvite,
} from '@/utils/pendingInvite'

const TOKEN = `${'Ab3_-'.repeat(8)}xyz`
const OTHER = 'z'.repeat(43)

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('inviteLinkFrom', () => {
  it.each([
    [TOKEN, TOKEN],
    [`  https://eventsplitkkf.vercel.app/invite/${TOKEN}\n`, TOKEN],
    [`You're invited to “Ooty” on EventSplit. Join here: https://x.app/invite/${TOKEN}?fbclid=1 see you`, TOKEN],
    [`https://x.app/invite/${TOKEN}#error=access_denied`, TOKEN],
    [`https://x.app/invite/${TOKEN.slice(0, 40)}`, null],
    [`https://x.app/invite/${TOKEN}extra`, null],
    ['https://x.app/events', null],
    ['', null],
    [undefined, null],
  ])('reads the token from %j', (text, token) => {
    expect(inviteLinkFrom(text)).toEqual(token && { token, shared: false })
  })

  it('tells the link for everyone from a personal one', () => {
    const link = inviteLinkFrom(`Join “Ooty” on EventSplit. Open this link: https://x.app/join/${TOKEN}`)
    expect(link).toEqual({ token: TOKEN, shared: true })
    expect(invitePath(link)).toBe(`/join/${TOKEN}`)
    expect(inviteLinkFrom(`https://x.app/join/${TOKEN.slice(1)}`)).toBeNull()
  })
})

describe('the remembered invitation', () => {
  it('is kept for seven days', () => {
    vi.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z') })
    rememberInvite(TOKEN)
    vi.setSystemTime(new Date('2026-12-31T09:59:00Z'))
    expect(pendingInvite()).toBe(TOKEN)
    vi.setSystemTime(new Date('2026-12-31T10:00:00Z'))
    expect(pendingInvite()).toBeNull()
  })

  it('is forgotten only for the invitation that was answered', () => {
    rememberInvite(TOKEN)
    forgetInvite(OTHER)
    expect(pendingInvite()).toBe(TOKEN)
    forgetInvite(TOKEN)
    expect(pendingInvite()).toBeNull()
  })

  it('ignores anything that is not an invitation, and storage that is blocked', () => {
    rememberInvite('../settings')
    expect(pendingInvite()).toBeNull()
    window.localStorage.setItem('eventsplit.pendingInvite', '{"token":"//evil.example","savedAt":1}')
    expect(pendingInvite()).toBeNull()
    window.localStorage.setItem('eventsplit.pendingInvite', 'not json')
    expect(pendingInvite()).toBeNull()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    expect(() => rememberInvite(TOKEN)).not.toThrow()
  })
})

describe('afterSignInPath', () => {
  it('prefers the page asked for, then the waiting invitation, then home', () => {
    expect(afterSignInPath(null)).toBe('/')
    rememberInvite(TOKEN)
    expect(afterSignInPath(null)).toBe(`/invite/${TOKEN}`)
    expect(afterSignInPath('https://evil.example')).toBe(`/invite/${TOKEN}`)
    expect(afterSignInPath('/events/abc/expenses')).toBe('/events/abc/expenses')
    rememberInvite(OTHER, { shared: true })
    expect(pendingInviteLink()).toEqual({ token: OTHER, shared: true })
    expect(afterSignInPath(null)).toBe(`/join/${OTHER}`)
  })
})
