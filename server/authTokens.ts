import jwt from 'jsonwebtoken'
import { env, jwtSecret } from './env.js'

export type AccessTokenPayload = {
  id: string
  tv: number
}

export function signAccessToken(userId: string, tokenVersion: number, expiresIn = env.JWT_EXPIRES_IN) {
  if (!jwtSecret) {
    throw new Error('JWT_SECRET is not configured')
  }
  return jwt.sign(
    { id: userId, tv: tokenVersion } satisfies AccessTokenPayload,
    jwtSecret,
    { expiresIn: expiresIn as jwt.SignOptions['expiresIn'] },
  )
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  if (!jwtSecret) {
    throw new Error('JWT_SECRET is not configured')
  }
  const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload & AccessTokenPayload
  if (!payload?.id || typeof payload.exp !== 'number') {
    throw new jwt.JsonWebTokenError('Invalid token payload')
  }
  return { id: String(payload.id), tv: Number(payload.tv || 0) }
}
