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
    throw new Error(
      'Cannot reach the API server. Start the backend with `npm run server:dev` (port 4000) while Vite is running.'
    )
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    if (response.status === 401 && !endpoint.startsWith('/api/auth/login')) {
      localStorage.removeItem('feeflow-token')
      localStorage.removeItem('feeflow-role')
      localStorage.removeItem('feeflow-user')
    }
    throw new Error(err.error || 'API request failed')
  }

  return response.json() as Promise<T>
}
