import { QueryClient } from '@tanstack/react-query'
import { isNetworkError } from '@/utils/errors'

// Errors that retrying can't fix: configuration, permissions, missing tables, bad ids.
const NON_RETRYABLE = new Set([
  'SUPABASE_NOT_CONFIGURED',
  '42501',
  '42P01',
  'PGRST205',
  'PGRST116',
  '22P02',
  'PGRST301',
  '42703',
  '42883',
  'PGRST202',
])

/**
 * postgrest-js already retries idempotent requests on network failures and
 * 503/520 responses (with back-off), so retrying those again here would only
 * delay the error state. Other unexpected errors get one retry.
 */
export function shouldRetryQuery(failureCount, error) {
  if (NON_RETRYABLE.has(String(error?.code))) return false
  if (isNetworkError(error)) return false
  return failureCount < 1
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: shouldRetryQuery,
      },
      mutations: {
        retry: false,
        // Fail fast offline instead of waiting silently: approvals, payments and
        // role changes need the server (spec §16.1), and the error says so.
        // Creating an expense is the exception; its hook saves it on the device.
        networkMode: 'always',
      },
    },
  })
}
