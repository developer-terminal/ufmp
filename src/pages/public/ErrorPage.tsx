import { useRouteError, isRouteErrorResponse, Link } from 'react-router-dom'
import { AlertTriangle, RefreshCw, Home, ChevronDown, ChevronUp, ShieldAlert, ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { APP_NAME, APP_DESCRIPTION } from '@/constants'

interface ErrorPageProps {
  error?: Error | null
  resetErrorBoundary?: () => void
}

export default function ErrorPage({ error: propError, resetErrorBoundary }: ErrorPageProps) {
  const routeError = useRouteError()
  const [showDetails, setShowDetails] = useState(false)

  const activeError = propError || routeError

  let errorMessage = 'An unexpected application error occurred.'
  let errorStatus = '500 Internal Error'
  let errorStack = ''

  if (isRouteErrorResponse(routeError)) {
    errorStatus = `${routeError.status} ${routeError.statusText}`
    errorMessage = routeError.data?.message || routeError.statusText || 'Requested route or resource could not be rendered.'
  } else if (activeError instanceof Error) {
    errorMessage = activeError.message
    errorStack = activeError.stack || ''
  } else if (typeof activeError === 'string') {
    errorMessage = activeError
  }

  const handleReload = () => {
    if (resetErrorBoundary) {
      resetErrorBoundary()
    } else {
      window.location.reload()
    }
  }

  const handleClearCacheAndReset = () => {
    localStorage.clear()
    sessionStorage.clear()
    window.location.href = '/login'
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-background via-muted/30 to-background">
      <div className="w-full max-w-lg space-y-6">
        {/* Header Logo */}
        <div className="flex items-center justify-center gap-3 mb-2">
          <img src="/logio.png" alt="UFM Logo" className="h-12 w-auto object-contain" />
          <div className="text-left">
            <h1 className="text-xl font-bold">{APP_NAME}</h1>
            <p className="text-xs text-muted-foreground">{APP_DESCRIPTION}</p>
          </div>
        </div>

        {/* Error Card */}
        <Card className="border shadow-2xl glass">
          <CardHeader className="text-center pb-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive mb-3">
              <AlertTriangle className="h-8 w-8" />
            </div>
            <CardTitle className="text-xl font-bold">Something Went Wrong</CardTitle>
            <CardDescription className="text-sm">
              We encountered an unhandled exception while processing this page.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Error Message Box */}
            <div className="p-3.5 rounded-lg bg-destructive/5 border border-destructive/20 text-destructive text-sm space-y-1">
              <div className="flex items-center justify-between font-mono text-xs font-semibold">
                <span>{errorStatus}</span>
                <span className="text-[10px] uppercase tracking-wider bg-destructive/10 px-2 py-0.5 rounded">Caught</span>
              </div>
              <p className="font-medium text-xs break-words">{errorMessage}</p>
            </div>

            {/* Collapsible Stack Trace */}
            {errorStack && (
              <div className="border rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowDetails(!showDetails)}
                  className="w-full flex items-center justify-between p-2.5 bg-muted/40 hover:bg-muted/80 text-xs font-medium text-muted-foreground transition-colors"
                >
                  <span>Technical Diagnostics / Stack Trace</span>
                  {showDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
                {showDetails && (
                  <pre className="p-3 text-[10px] font-mono bg-black/90 text-emerald-400 overflow-x-auto max-h-48 scrollbar-thin">
                    {errorStack}
                  </pre>
                )}
              </div>
            )}
          </CardContent>

          <CardFooter className="flex flex-col gap-2 pt-2">
            <div className="grid grid-cols-2 gap-2 w-full">
              <Button onClick={handleReload} className="w-full">
                <RefreshCw className="h-4 w-4 mr-2" /> Reload Page
              </Button>
              <Button variant="outline" asChild className="w-full">
                <Link to="/admin">
                  <Home className="h-4 w-4 mr-2" /> Admin Dashboard
                </Link>
              </Button>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={handleClearCacheAndReset}
              className="text-xs text-muted-foreground hover:text-destructive w-full mt-1"
            >
              Clear Local Cache & Reset Session
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  )
}
