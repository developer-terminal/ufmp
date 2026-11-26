import { clearSessionHints } from '@/utils/session'

const API_BASE = import.meta.env.VITE_API_URL ?? ''

function isLocalhost(): boolean {
  return typeof window !== 'undefined' && /localhost|127\.0\.0\.1/.test(window.location.hostname)
}

function unreachableServerMessage(): string {
  return isLocalhost()
    ? 'Cannot reach the API server. Start the backend with `npm run server:dev` (port 4000) while Vite is running.'
    : 'Cannot reach the server. Please try again in a moment.'
}

function isImportEndpoint(endpoint: string): boolean {
  return /\/(?:import|master-import)(?:\?|$)/i.test(endpoint)
}

function apiErrorMessage(endpoint: string, status: number, serverError?: string, rawBody?: string): string {
  if (serverError) return serverError
  if (endpoint.includes('/api/auth/login') && status === 401) {
    return 'Incorrect credentials'
  }
  const isImport = isImportEndpoint(endpoint)
  if (status === 413) {
    return isImport
      ? 'File is too large to upload. Use a CSV under 4.5MB.'
      : 'Upload is too large. Please choose a smaller file.'
  }
  if (isImport && (status === 502 || status === 504 || status === 408)) {
    return 'Import timed out. Retry — the file will be imported in smaller batches.'
  }
  if (isLocalhost() && !rawBody && (status === 500 || status === 502 || status === 503 || status === 504)) {
    return unreachableServerMessage()
  }
  if (status === 504 || status === 408) {
    return 'Request timed out. Please try again in a moment.'
  }
  if (status === 502 || status === 503) {
    return 'Server is temporarily unavailable. Please try again in a moment.'
  }
  return `API request failed (${status})`
}

export async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {})

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    // The session JWT travels in an HttpOnly cookie; `include` keeps it attached on cross-origin API setups.
    response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
      credentials: 'include',
    })
  } catch {
    throw new Error(unreachableServerMessage())
  }

  if (!response.ok) {
    const raw = await response.text().catch(() => '')
    let err: { error?: string } = {}
    try { err = raw ? JSON.parse(raw) as { error?: string } : {} } catch { err = {} }
    if (response.status === 401 && !endpoint.startsWith('/api/auth/login')) {
      clearSessionHints()
    }
    throw new Error(apiErrorMessage(endpoint, response.status, err.error, raw))
  }

  return response.json() as Promise<T>
}
