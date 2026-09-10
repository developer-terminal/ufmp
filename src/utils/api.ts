const API_BASE = import.meta.env.VITE_API_URL ?? ''

function isJwtToken(token: string) {
  return token.split('.').length === 3
}

export async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('feeflow-token')
  const headers = new Headers(options.headers || {})
  
  if (token && isJwtToken(token)) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers
    })
  } catch {
    const isLocal = typeof window !== 'undefined' && /localhost|127\.0\.0\.1/.test(window.location.hostname)
    throw new Error(
      isLocal
        ? 'Cannot reach the API server. Start the backend with `npm run server:dev` (port 4000) while Vite is running.'
        : 'Cannot reach the server. Please try again in a moment.',
    )
  }

  if (!response.ok) {
    const raw = await response.text().catch(() => '')
    let err: { error?: string } = {}
    try { err = raw ? JSON.parse(raw) as { error?: string } : {} } catch { err = {} }
    if (response.status === 401 && !endpoint.startsWith('/api/auth/login')) {
      localStorage.removeItem('feeflow-token')
      localStorage.removeItem('feeflow-role')
      localStorage.removeItem('feeflow-user')
    }
    const isLogin = endpoint.includes('/api/auth/login')
    throw new Error(
      err.error
        || (isLogin && response.status === 401
          ? 'Incorrect credentials'
          : response.status === 413
            ? 'File is too large to upload. Use a CSV under 4.5MB.'
            : response.status === 502 || response.status === 504 || response.status === 408
              ? 'Import timed out. Retry — the file will be imported in smaller batches.'
              : `API request failed (${response.status})`),
    )
  }

  return response.json() as Promise<T>
}
