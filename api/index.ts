import type { Request, Response } from 'express'
import app, { seedDefaultAdmins } from '../server/index.js'
import { connectDatabase, ensureIndexes, isDbConnected } from '../server/db.js'

export default async function handler(req: Request, res: Response) {
  try {
    if (!isDbConnected()) {
      await connectDatabase()
      await ensureIndexes()
      if (typeof seedDefaultAdmins === 'function') {
        await seedDefaultAdmins()
      }
    }
  } catch (err: any) {
    console.error('[vercel] database connection failed:', err.message)
    return res.status(503).json({
      error: 'Database connection failed',
      code: 'DB_UNAVAILABLE',
      detail: err.message,
    })
  }

  return app(req, res)
}
