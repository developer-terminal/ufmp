import 'dotenv/config'
import dns from 'node:dns'
import { z } from 'zod'
import { sanitizeMongoUri, ensureMongoDatabase } from './mongoUri.js'

const isVercelBuild = !!process.env.VERCEL && process.env.NODE_ENV !== 'production'
const isProduction = process.env.NODE_ENV === 'production'

const WEAK_JWT_SECRETS = new Set([
  'fallback-secret-for-vercel-build-only',
  'replace-with-a-long-random-secret',
  'secret',
  'jwt_secret',
  'changeme',
])

const envSchema = z.object({
  MONGODB_URI: isVercelBuild ? z.string().optional() : z.string().min(1),
  PORT: z.coerce.number().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173').refine(
    (v) => !v.split(',').map((s) => s.trim()).includes('*'),
    { message: 'CORS_ORIGIN must not be a wildcard (*) — set specific origins for production' },
  ),
  DNS_SERVERS: z.string().optional(),
  /** Public web app origin used in emailed links (password reset, payment links). Defaults to the first CORS origin. */
  APP_PUBLIC_URL: z.string().optional(),
  JWT_SECRET: isVercelBuild
    ? z.string().optional()
    : z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().regex(/^\d+[smhd]$/, 'JWT_EXPIRES_IN must be a duration like 8h, 30m, 1d').default('8h'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_API_VERSION: z.string().optional(),
  WHATSAPP_TEMPLATE_NAME: z.string().optional(),
  WHATSAPP_TEMPLATE_LANG: z.string().default('en'),
  SMS_PROVIDER: z.string().optional(),
  SMS_API_KEY: z.string().optional(),
  SMS_SENDER_ID: z.string().optional(),
  UPLOAD_DIR: z.string().optional(),
  UPLOAD_LEGACY_DIR: z.string().optional(),
  UPLOAD_MAX_BYTES: z.coerce.number().optional(),
  NODE_ENV: z.string().optional(),
})

const parsed = envSchema.safeParse(process.env)
if (!parsed.success) {
  const issue = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
  throw new Error(`Invalid environment configuration: ${issue}`)
}

export const env = parsed.data
if (env.MONGODB_URI) {
  env.MONGODB_URI = ensureMongoDatabase(env.MONGODB_URI)
}

{
  const origins = new Set(
    String(env.CORS_ORIGIN || 'http://localhost:5173')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  )
  origins.add('https://feeflow-portal.vercel.app')
  for (const vercelHost of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (vercelHost) {
      origins.add(`https://${vercelHost}`)
    }
  }
  env.CORS_ORIGIN = [...origins].join(',')
}

const secret = env.JWT_SECRET || ''
const secretIsWeak = !secret || secret.length < 32 || WEAK_JWT_SECRETS.has(secret.toLowerCase())

if (!isVercelBuild && secretIsWeak) {
  if (isProduction) {
    throw new Error('Production requires a strong JWT_SECRET (min 32 characters, not a placeholder).')
  }
  console.warn('[env] JWT_SECRET is missing, short, or a known placeholder. Set a unique secret of at least 32 characters before production.')
}

export const jwtSecret = secret

/** Single origin (no commas, no trailing slash) for links that are emailed to users. */
export function appPublicOrigin(): string {
  const explicit = String(env.APP_PUBLIC_URL || '').trim()
  const fallback = String(env.CORS_ORIGIN || '').split(',')[0]?.trim() || 'http://localhost:5173'
  return (explicit || fallback).replace(/\/+$/, '')
}

if (env.DNS_SERVERS) {
  dns.setServers(env.DNS_SERVERS.split(',').map((server) => server.trim()))
}
