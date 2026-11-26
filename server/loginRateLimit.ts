import { LoginAttempt } from './models.js'

/**
 * Login / password-reset throttling backed by MongoDB, so the limit is shared by every
 * serverless instance (an in-memory Map is per process and resets on each cold start).
 * Expired windows are removed by a TTL index on `resetAt`.
 */

function readNumber(name: string, fallback: number) {
  const raw = Number(process.env[name])
  return Number.isFinite(raw) && raw > 0 ? raw : fallback
}

export function loginRateWindowMs() {
  return readNumber('LOGIN_RATE_WINDOW_MS', 15 * 60 * 1000)
}

export function loginMaxAttemptsPerId() {
  return readNumber('LOGIN_MAX_ATTEMPTS_PER_ID', 5)
}

export function loginMaxAttemptsPerIp() {
  return readNumber('LOGIN_MAX_ATTEMPTS_PER_IP', 20)
}

type TakeResult = { ok: true } | { ok: false; retryAfterSec: number }

function isDuplicateKey(error: unknown) {
  return Boolean(error && typeof error === 'object' && (error as { code?: number }).code === 11000)
}

async function take(key: string, max: number, windowMs: number): Promise<TakeResult> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const now = new Date()

    // 1) An active window exists: increment it atomically.
    const bumped = await LoginAttempt.findOneAndUpdate(
      { _id: key, resetAt: { $gt: now } },
      { $inc: { count: 1 } },
      { new: true, lean: true },
    )
    if (bumped) {
      if (bumped.count > max) {
        const retryAfterSec = Math.max(1, Math.ceil((new Date(bumped.resetAt).getTime() - now.getTime()) / 1000))
        return { ok: false, retryAfterSec }
      }
      return { ok: true }
    }

    // 2) No active window: start one. Only an expired document matches the filter; a concurrent
    //    fresh window makes this upsert hit a duplicate key, so loop and increment that window instead.
    try {
      await LoginAttempt.updateOne(
        { _id: key, resetAt: { $lte: now } },
        { $set: { count: 1, resetAt: new Date(now.getTime() + windowMs) } },
        { upsert: true },
      )
      return { ok: true }
    } catch (error) {
      if (isDuplicateKey(error)) continue
      throw error
    }
  }
  return { ok: false, retryAfterSec: 1 }
}

export async function consumeLoginAttempt(ip: string, identifier: string): Promise<TakeResult> {
  const windowMs = loginRateWindowMs()
  const idKey = `id:${String(identifier || '').trim().toLowerCase()}`
  const ipKey = `ip:${ip || 'unknown'}`
  const idResult = await take(idKey, loginMaxAttemptsPerId(), windowMs)
  if (!idResult.ok) return idResult
  return take(ipKey, loginMaxAttemptsPerIp(), windowMs)
}

export async function resetLoginRateLimit() {
  await LoginAttempt.deleteMany({})
}
