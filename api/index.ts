import type { Request, Response } from 'express'
import app from '../server/index.js'
import { connectDatabase, ensureIndexes, isDbConnected } from '../server/db.js'
import { ensureBootstrapUsers } from '../server/authBootstrap.js'

export default async function handler(req: Request, res: Response) {
  try {
    if (!isDbConnected()) {
      await connectDatabase()
      await ensureIndexes()
      await ensureBootstrapUsers()
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[vercel] database connection failed:', message)
    return res.status(503).json({
      error: 'Database connection failed',
      code: 'DB_UNAVAILABLE',
      detail: message,
    })
  }

  return app(req, res)
}
