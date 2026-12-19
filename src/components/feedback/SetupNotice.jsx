import { Database } from 'lucide-react'
import { cn } from '@/utils/cn'

/**
 * Shown on the auth screens while VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
 * are missing, so the app explains itself instead of failing silently.
 */
export function SetupNotice({ className }) {
  return (
    <div role="status" className={cn('rounded-xl border border-pending/40 bg-pending/10 p-4 text-sm', className)}>
      <div className="flex items-center gap-2 font-semibold text-ink">
        <Database className="size-4" aria-hidden="true" />
        Supabase isn&apos;t connected yet
      </div>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink-muted">
        <li>
          Copy <code className="rounded bg-card px-1">.env.example</code> to{' '}
          <code className="rounded bg-card px-1">.env.local</code>.
        </li>
        <li>
          Set <code className="rounded bg-card px-1">VITE_SUPABASE_URL</code> and{' '}
          <code className="rounded bg-card px-1">VITE_SUPABASE_ANON_KEY</code> from your Supabase project&apos;s API
          settings.
        </li>
        <li>Restart the dev server. Sign-in stays disabled until then.</li>
      </ol>
    </div>
  )
}
