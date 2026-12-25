import { QueryClientProvider } from '@tanstack/react-query'
import { ErrorBoundary } from 'react-error-boundary'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Toaster } from 'sonner'
import { ErrorFallback } from '@/components/feedback/ErrorFallback'
import { OfflineCache } from '@/components/pwa/OfflineCache'
import { PwaUpdatePrompt } from '@/components/pwa/PwaUpdatePrompt'
import { createQueryClient } from '@/config/queryClient'
import { AuthProvider } from '@/context/AuthContext'
import { routes } from '@/routes/routes'

const queryClient = createQueryClient()
const router = createBrowserRouter(routes)

export default function App() {
  return (
    <ErrorBoundary FallbackComponent={ErrorFallback}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <OfflineCache />
          <RouterProvider router={router} />
          <PwaUpdatePrompt />
          <Toaster
            position="top-center"
            offset={{ top: 'calc(var(--safe-top) + 24px)' }}
            mobileOffset={{ top: 'calc(var(--safe-top) + 16px)' }}
            richColors
            closeButton
            toastOptions={{ className: 'font-sans' }}
          />
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}
