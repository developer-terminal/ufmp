type Bucket = { count: number; resetAt: number }

const buckets = new Map<string, Bucket>()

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

function take(key: string, max: number, windowMs: number): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now()
  const current = buckets.get(key)
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { ok: true }
  }
  if (current.count >= max) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) }
  }
  current.count += 1
  return { ok: true }
}

export function consumeLoginAttempt(ip: string, identifier: string) {
  const windowMs = loginRateWindowMs()
  const idKey = `id:${String(identifier || '').trim().toLowerCase()}`
  const ipKey = `ip:${ip || 'unknown'}`
  const idResult = take(idKey, loginMaxAttemptsPerId(), windowMs)
  if (!idResult.ok) return idResult
  return take(ipKey, loginMaxAttemptsPerIp(), windowMs)
}

export function resetLoginRateLimit() {
  buckets.clear()
}

setInterval(() => {
  const now = Date.now()
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key)
  }
}, 60_000).unref?.()
