import { z } from 'zod'
import { PASSWORD_MIN_LENGTH } from '@/config/constants'

/**
 * Form validation for the auth and profile screens. The password rules
 * mirror supabase/config.jsonc (minimum_password_length = 8,
 * password_requirements = letters_digits); set the same values in the hosted
 * project's Auth settings.
 */

const email = z
  .string()
  .trim()
  .min(1, { error: 'Enter your email address.' })
  .max(254, { error: 'That email address is too long.' })
  .pipe(z.email({ error: 'Enter a valid email address.' }))

const newPassword = z
  .string()
  .min(PASSWORD_MIN_LENGTH, { error: `Use at least ${PASSWORD_MIN_LENGTH} characters.` })
  .max(72, { error: 'Use 72 characters or fewer.' })
  .regex(/[A-Za-z]/, { error: 'Include at least one letter.' })
  .regex(/[0-9]/, { error: 'Include at least one number.' })

const fullName = z
  .string()
  .trim()
  .min(2, { error: 'Enter your name (at least 2 characters).' })
  .max(120, { error: 'Use 120 characters or fewer.' })

export const optionalPhone = z
  .string()
  .trim()
  .max(20, { error: 'Use 20 characters or fewer.' })
  // Same pattern as the CHECK on profiles.phone.
  .refine((value) => value === '' || /^\+?[0-9][0-9 ()-]{5,18}$/.test(value), {
    error: 'Enter a valid phone number, e.g. +91 98765 43210.',
  })

function passwordsMatch(values, ctx) {
  if (values.password !== values.confirmPassword) {
    ctx.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Passwords do not match.' })
  }
}

export const loginSchema = z.object({
  email,
  password: z.string().min(1, { error: 'Enter your password.' }),
})

export const registerSchema = z
  .object({
    fullName,
    email,
    password: newPassword,
    confirmPassword: z.string().min(1, { error: 'Confirm your password.' }),
  })
  .superRefine(passwordsMatch)

export const forgotPasswordSchema = z.object({ email })

export const resetPasswordSchema = z
  .object({
    password: newPassword,
    confirmPassword: z.string().min(1, { error: 'Confirm your password.' }),
  })
  .superRefine(passwordsMatch)

export const profileSchema = z.object({
  fullName,
  phone: optionalPhone,
})
