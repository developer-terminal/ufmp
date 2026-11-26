import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { User } from './models.js'
import { verifyAccessToken } from './authTokens.js'
import { cookieRequestOriginAllowed, readSessionCookie } from './sessionCookie.js'
import { hasAdminPermission, type AdminPermission, type AuthRole, type AuthUser } from './authPermissions.js'
import { normalizeManagedLocations, resolveUniversityCodesForLocations } from './universityScope.js'

export type { AuthUser, AuthRole, AdminPermission }
export { hasAdminPermission }
export { authorizeStudentRecord, requireStudentOwnership } from './authAuthorize.js'

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  if (!req.path.startsWith('/api')) return next()

  const started = Date.now()
  res.on('finish', () => {
    const ms = Date.now() - started
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'log'
    console[level](`[api] ${req.method} ${req.path} → ${res.statusCode} (${ms}ms)`)
  })
  next()
}

export function getAuthUser(response: Response): AuthUser {
  return response.locals.user as AuthUser
}

function toAuthUser(user: {
  id: string
  role: AuthRole
  email?: string
  name?: string
  status?: string
  tokenVersion?: number
  mustChangePassword?: boolean
  studentId?: unknown
  universityId?: string
  universityCode?: string
  universityName?: string
  managedUniversityCodes?: string[]
  managedLocations?: string[]
  permissions?: Record<string, boolean>
}): AuthUser {
  return {
    id: String(user.id),
    role: user.role,
    email: user.email,
    name: user.name,
    status: user.status || 'active',
    tokenVersion: Number(user.tokenVersion || 0),
    mustChangePassword: Boolean(user.mustChangePassword),
    studentId: user.studentId ? String(user.studentId) : undefined,
    universityId: user.universityId ? String(user.universityId) : undefined,
    universityCode: user.universityCode,
    universityName: user.universityName,
    managedUniversityCodes: Array.isArray(user.managedUniversityCodes)
      ? user.managedUniversityCodes.map((code) => String(code))
      : [],
    managedLocations: Array.isArray(user.managedLocations)
      ? user.managedLocations.map((location) => String(location))
      : [],
    permissions: user.permissions && typeof user.permissions === 'object' ? { ...user.permissions } : {},
  }
}

export async function requireAuth(request: Request, response: Response, next: NextFunction) {
  try {
    const header = request.headers.authorization
    let rawToken: string | null = null
    let viaCookie = false
    if (header?.startsWith('Bearer ')) {
      rawToken = header.slice(7)
    } else {
      rawToken = readSessionCookie(request)
      viaCookie = Boolean(rawToken)
    }
    if (!rawToken) {
      return response.status(401).json({ error: 'Authentication required', code: 'AUTH_REQUIRED' })
    }
    if (viaCookie && !cookieRequestOriginAllowed(request)) {
      return response.status(403).json({ error: 'Cross-origin request rejected', code: 'FORBIDDEN_ORIGIN' })
    }

    const payload = verifyAccessToken(rawToken)
    const user = await User.findById(payload.id)
      .select('role status tokenVersion studentId universityId universityCode universityName managedUniversityCodes managedLocations permissions name email mustChangePassword')
      .exec()

    if (!user) {
      return response.status(401).json({ error: 'Invalid token — please sign in again', code: 'AUTH_INVALID' })
    }

    const tokenVersion = Number(user.tokenVersion || 0)
    if (payload.tv !== tokenVersion) {
      return response.status(401).json({ error: 'Session expired — please sign in again', code: 'AUTH_REVOKED' })
    }

    if (user.status === 'inactive' || user.status === 'suspended') {
      return response.status(403).json({ error: 'This account is inactive. Contact Super Admin.', code: 'AUTH_INACTIVE' })
    }

    const managedLocations = normalizeManagedLocations(user.managedLocations as string[] | undefined)
    let managedUniversityCodes = user.managedUniversityCodes as string[] | undefined
    if (user.role === 'audit') {
      managedUniversityCodes = await resolveUniversityCodesForLocations(managedLocations)
    }

    response.locals.user = toAuthUser({
      id: user.id,
      role: user.role as AuthRole,
      email: user.email,
      name: user.name,
      status: user.status,
      tokenVersion,
      mustChangePassword: Boolean(user.mustChangePassword),
      studentId: user.studentId,
      universityId: user.universityId,
      universityCode: user.universityCode,
      universityName: user.universityName,
      managedUniversityCodes,
      managedLocations,
      permissions: user.permissions as Record<string, boolean> | undefined,
    })

    if (user.mustChangePassword) {
      const path = String(request.path || '')
      const allowed =
        path === '/api/auth/change-password' ||
        path === '/api/auth/logout' ||
        path === '/api/auth/me' ||
        path === '/api/students/me'
      if (!allowed) {
        return response.status(403).json({
          error: 'You must set a new password before continuing.',
          code: 'MUST_CHANGE_PASSWORD',
        })
      }
    }
    next()
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return response.status(401).json({ error: 'Session expired — please sign in again', code: 'AUTH_EXPIRED' })
    }
    return response.status(401).json({ error: 'Invalid token — please sign in again', code: 'AUTH_INVALID' })
  }
}

export function requireRole(...roles: AuthRole[]) {
  return (_request: Request, response: Response, next: NextFunction) => {
    const user = getAuthUser(response)
    if (!user || !roles.includes(user.role)) {
      return response.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' })
    }
    next()
  }
}

export function requireUniversityScope() {
  return (_request: Request, response: Response, next: NextFunction) => {
    const user = getAuthUser(response)
    if (user.role === 'audit') {
      if (!user.managedLocations?.length) {
        return response.status(403).json({
          error: 'Location scope is not configured for this audit account',
          code: 'FORBIDDEN',
        })
      }
      return next()
    }
    if (user.role !== 'university') return next()
    if (!user.universityCode && !user.universityName && !user.universityId) {
      return response.status(403).json({
        error: 'University scope is not configured for this account',
        code: 'FORBIDDEN',
      })
    }
    next()
  }
}

export function requirePermission(flag: AdminPermission) {
  return (_request: Request, response: Response, next: NextFunction) => {
    const user = getAuthUser(response)
    if (!hasAdminPermission(user, flag)) {
      return response.status(403).json({
        error: flag === 'canDeleteStudents'
          ? 'This account cannot delete students'
          : 'Forbidden',
        code: 'FORBIDDEN',
      })
    }
    next()
  }
}

/** University portal may export its own scoped list; admins need canViewReports. */
export function requireExportAccess() {
  return (_request: Request, response: Response, next: NextFunction) => {
    const user = getAuthUser(response)
    if (user.role === 'university' || user.role === 'super-admin' || user.role === 'audit') return next()
    if (user.role === 'admin' && hasAdminPermission(user, 'canViewReports')) return next()
    return response.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' })
  }
}

export function authenticate(roles?: AuthRole[]) {
  return (request: Request, response: Response, next: NextFunction) => {
    void requireAuth(request, response, (error?: unknown) => {
      if (error) return next(error)
      if (response.headersSent) return
      if (roles?.length) return requireRole(...roles)(request, response, next)
      next()
    })
  }
}
