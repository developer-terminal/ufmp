/**
 * Browser session state.
 *
 * The JWT is stored only in an HttpOnly cookie set by the server, so page scripts can never read it.
 * What this module keeps in localStorage is non-secret: the role hint (used for routing while a
 * session exists) and the cached user profile.
 */

const LEGACY_TOKEN_KEY = 'feeflow-token'
const ROLE_KEY = 'feeflow-role'
const USER_KEY = 'feeflow-user'

/** True when a login has happened in this browser. The server still decides whether the cookie is valid. */
export function hasSession(): boolean {
  return Boolean(localStorage.getItem(ROLE_KEY))
}

/** Forget the local session hints. The server cookie is cleared by /api/auth/logout. */
export function clearSessionHints(): void {
  localStorage.removeItem(LEGACY_TOKEN_KEY)
  localStorage.removeItem(ROLE_KEY)
  localStorage.removeItem(USER_KEY)
}

// Older builds stored the JWT in localStorage. Remove any copy left behind, as soon as this module loads.
localStorage.removeItem(LEGACY_TOKEN_KEY)
