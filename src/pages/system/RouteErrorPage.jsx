import { isRouteErrorResponse, useRouteError } from 'react-router'
import { ErrorFallback } from '@/components/feedback/ErrorFallback'
import NotFoundPage from './NotFoundPage'

/** Router-level error element: 404 responses get the not-found page, anything else the error screen. */
export default function RouteErrorPage() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />
  return <ErrorFallback error={error} resetErrorBoundary={() => window.location.reload()} />
}
