import mongoose from 'mongoose'
import type { NextFunction, Request, Response } from 'express'
import { env } from './env.js'

let connecting: Promise<typeof mongoose> | null = null

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1
}

export async function connectDatabase(uri = env.MONGODB_URI): Promise<typeof mongoose> {
  if (!uri) {
    throw new Error('MONGODB_URI is not configured')
  }
  if (isDbConnected()) return mongoose
  if (connecting) return connecting

  mongoose.connection.on('disconnected', () => {
    console.warn('[db] MongoDB disconnected')
  })
  mongoose.connection.on('error', (err) => {
    console.error('[db] MongoDB connection error:', err.message)
  })
  mongoose.connection.on('reconnected', () => {
    console.log('[db] MongoDB reconnected')
  })

  connecting = mongoose.connect(uri, {
    serverSelectionTimeoutMS: 15_000,
    socketTimeoutMS: 45_000,
    maxPoolSize: 10,
  }).then((conn) => {
    console.log('[db] MongoDB connected')
    return conn
  }).finally(() => {
    connecting = null
  })

  return connecting
}

export async function ensureDbConnected(_req: Request, res: Response, next: NextFunction) {
  if (isDbConnected()) return next()

  try {
    await connectDatabase()
    next()
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Database unavailable'
    console.error('[db] ensureDbConnected failed:', message)
    res.status(503).json({
      error: 'Database unavailable. Check MONGODB_URI and network connectivity.',
      code: 'DB_UNAVAILABLE',
    })
  }
}

export async function ensureIndexes() {
  const { Student, Payment } = await import('./models.js')
  await Promise.all([
    Student.collection.createIndex({ sdmId: 1 }),
    Student.collection.createIndex({ universityCode: 1 }),
    Payment.collection.createIndex({ studentId: 1, createdAt: -1 }),
  ]).catch((err: Error) => {
    console.warn('[db] index creation warning:', err.message)
  })
}
