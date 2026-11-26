import type { Request, Response } from 'express'
import { env } from './env.js'

/**
 * Browser sessions live in an HttpOnly cookie, so the JWT is never readable by page scripts
 * (an XSS can no longer exfiltrate it from localStorage). API clients may still send a Bearer header.
 */
export const SESSION_COOKIE = 'ufm_session'

const UNIT_SECONDS: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 }

function sessionMaxAgeSeconds(): number {
  const match = /^(\d+)([smhd])$/.exec(String(env.JWT_EXPIRES_IN || ''))
  if (!match) return 8 * 3600
  return Number(match[1]) * UNIT_SECONDS[match[2]]
}

function cookieAttributes(maxAge: number): string[] {
  const attributes = ['Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`]
  // Secure in production (HTTPS). Local http development still works because browsers accept cookies on localhost.
  if (process.env.NODE_ENV === 'production') attributes.push('Secure')
  return attributes
}

export function setSessionCookie(response: Response, token: string) {
  response.append('Set-Cookie', [`${SESSION_COOKIE}=${encodeURIComponent(token)}`, ...cookieAttributes(sessionMaxAgeSeconds())].join('; '))
}

export function clearSessionCookie(response: Response) {
  response.append('Set-Cookie', [`${SESSION_COOKIE}=`, ...cookieAttributes(0)].join('; '))
}

export function readSessionCookie(request: Request): string | null {
  const header = request.headers.cookie
  if (!header) return null
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    if (part.slice(0, index).trim() !== SESSION_COOKIE) continue
    try {
      const value = decodeURIComponent(part.slice(index + 1).trim())
      return value || null
    } catch {
      return null
    }
  }
  return null
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Cookie-authenticated writes must come from an origin we serve. SameSite=Lax already blocks
 * cross-site POSTs; this check also rejects a mismatched Origin header when one is sent.
 */
export function cookieRequestOriginAllowed(request: Request): boolean {
  if (SAFE_METHODS.has(request.method)) return true
  const origin = request.headers.origin
  if (!origin) return true
  const allowed = String(env.CORS_ORIGIN || '').split(',').map((item) => item.trim()).filter(Boolean)
  return allowed.includes(origin)
}
