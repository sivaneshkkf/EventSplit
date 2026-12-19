import { describe, expect, it } from 'vitest'
import { loginSchema, profileSchema, registerSchema, resetPasswordSchema } from '@/validations/auth.schemas'

function issues(schema, values) {
  const result = schema.safeParse(values)
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message]))
}

describe('auth schemas', () => {
  it('login trims the email and requires a password', () => {
    const result = loginSchema.safeParse({ email: '  me@example.com ', password: 'x' })
    expect(result.success).toBe(true)
    expect(result.data.email).toBe('me@example.com')
    expect(issues(loginSchema, { email: 'nope', password: '' })).toEqual({
      email: 'Enter a valid email address.',
      password: 'Enter your password.',
    })
  })

  it('register enforces the password rules and matching confirmation', () => {
    const base = { fullName: 'Siva', email: 'siva@example.com' }
    expect(issues(registerSchema, { ...base, password: 'short1', confirmPassword: 'short1' }).password).toMatch(
      /at least 8/,
    )
    expect(
      issues(registerSchema, { ...base, password: 'onlyletters', confirmPassword: 'onlyletters' }).password,
    ).toMatch(/number/)
    expect(issues(registerSchema, { ...base, password: '12345678', confirmPassword: '12345678' }).password).toMatch(
      /letter/,
    )
    expect(issues(registerSchema, { ...base, password: 'abcdefg1', confirmPassword: 'abcdefg2' }).confirmPassword).toBe(
      'Passwords do not match.',
    )
    expect(registerSchema.safeParse({ ...base, password: 'abcdefg1', confirmPassword: 'abcdefg1' }).success).toBe(true)
  })

  it('register requires a name', () => {
    expect(
      issues(registerSchema, { fullName: ' ', email: 'a@b.co', password: 'abcdefg1', confirmPassword: 'abcdefg1' })
        .fullName,
    ).toMatch(/name/)
  })

  it('reset password uses the same rules', () => {
    expect(resetPasswordSchema.safeParse({ password: 'newpass12', confirmPassword: 'newpass12' }).success).toBe(true)
    expect(issues(resetPasswordSchema, { password: 'newpass12', confirmPassword: 'x' }).confirmPassword).toBeDefined()
  })

  it('profile phone is optional but must look like a phone number', () => {
    expect(profileSchema.safeParse({ fullName: 'Siva', phone: '' }).success).toBe(true)
    expect(profileSchema.safeParse({ fullName: 'Siva', phone: '+91 98765 43210' }).success).toBe(true)
    expect(issues(profileSchema, { fullName: 'Siva', phone: 'call me' }).phone).toMatch(/valid phone/)
  })
})
