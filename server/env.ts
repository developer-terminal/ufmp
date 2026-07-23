import 'dotenv/config'
import dns from 'node:dns'
import { z } from 'zod'

const isVercel = !!process.env.VERCEL

export const env = z.object({
  MONGODB_URI: isVercel ? z.string().optional() : z.string().min(1),
  PORT: z.coerce.number().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DNS_SERVERS: z.string().optional(),
  JWT_SECRET: isVercel ? z.string().optional() : z.string().min(32),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  NODE_ENV: z.string().optional(),
}).parse(process.env)

export const jwtSecret = env.JWT_SECRET || 'fallback-secret-for-vercel-build-only'

if (env.DNS_SERVERS) {
  dns.setServers(env.DNS_SERVERS.split(',').map((server) => server.trim()))
}
