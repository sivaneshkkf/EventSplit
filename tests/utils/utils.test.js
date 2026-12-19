import { describe, expect, it } from 'vitest'
import { getErrorMessage, isNetworkError } from '@/utils/errors'
import { isUuid } from '@/utils/ids'
import { getInitials } from '@/utils/initials'
import { loginPathFor, safeRedirectPath } from '@/utils/redirect'

describe('safeRedirectPath', () => {
  it('keeps same-origin paths with query and hash', () => {
    expect(safeRedirectPath('/events/abc/expenses?tab=1#top')).toBe('/events/abc/expenses?tab=1#top')
  })

  it.each([
    ['https://evil.example/phish'],
    ['//evil.example'],
    ['/\\evil.example'],
    ['javascript:alert(1)'],
    ['events'],
    [''],
    [null],
    ['/ok\u0000'],
  ])('rejects unsafe value %j', (value) => {
    expect(safeRedirectPath(value)).toBe('/')
  })

  it('never redirects back to an auth page', () => {
    expect(safeRedirectPath('/login')).toBe('/')
    expect(safeRedirectPath('/register?redirect=/x')).toBe('/')
  })

  it('builds a login path that returns to the current location', () => {
    expect(loginPathFor({ pathname: '/events/1/expenses', search: '?q=a', hash: '' })).toBe(
      '/login?redirect=%2Fevents%2F1%2Fexpenses%3Fq%3Da',
    )
    expect(loginPathFor({ pathname: '/', search: '', hash: '' })).toBe('/login')
  })
})

describe('getErrorMessage', () => {
  it('maps Supabase auth error codes to friendly text', () => {
    expect(getErrorMessage({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe(
      'Incorrect email or password.',
    )
    expect(getErrorMessage({ message: 'Email not confirmed' })).toMatch(/verify your email/i)
  })

  it('maps Postgres permission and missing-table errors', () => {
    expect(getErrorMessage({ code: '42501', message: 'permission denied' })).toMatch(/permission/i)
    expect(getErrorMessage({ code: 'PGRST205', message: 'Could not find the table' })).toMatch(/migrations/i)
  })

  it('recognises network failures', () => {
    const error = { message: 'TypeError: Failed to fetch' }
    expect(isNetworkError(error)).toBe(true)
    expect(getErrorMessage(error)).toMatch(/can't reach the server/i)
  })

  it('falls back to the error message, then a generic message', () => {
    expect(getErrorMessage({ message: 'Custom rule broken' })).toBe('Custom rule broken')
    expect(getErrorMessage(null)).toMatch(/something went wrong/i)
  })
})

describe('small helpers', () => {
  it('validates UUIDs', () => {
    expect(isUuid('11111111-1111-4111-8111-111111111111')).toBe(true)
    expect(isUuid('create')).toBe(false)
    expect(isUuid(undefined)).toBe(false)
  })

  it('builds initials', () => {
    expect(getInitials('Siva Kumar')).toBe('SK')
    expect(getInitials('arun')).toBe('A')
    expect(getInitials('  ')).toBe('?')
  })
})
