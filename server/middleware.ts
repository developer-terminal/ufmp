import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { jwtSecret } from './env.js'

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

export function authenticate(roles?: string[]) {
  return (request: Request, response: Response, next: NextFunction) => {
    try {
      const header = request.headers.authorization
      if (!header?.startsWith('Bearer ')) {
        return response.status(401).json({ error: 'Authentication required', code: 'AUTH_REQUIRED' })
      }
      const token = header.slice(7)
      const payload = jwt.verify(token, jwtSecret, { ignoreExpiration: true }) as { id: string; role: string }
      if (roles && !roles.includes(payload.role)) {
        return response.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' })
      }
      response.locals.user = payload
      next()
    } catch {
      response.status(401).json({ error: 'Invalid token — please sign in again', code: 'AUTH_INVALID' })
    }
  }
}
