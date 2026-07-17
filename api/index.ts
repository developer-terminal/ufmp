import type { Request, Response } from 'express'
import mongoose from 'mongoose'
import app, { seedDefaultAdmins } from '../server/index.js'

let cachedConnection: typeof mongoose | null = null

async function connectToDatabase() {
  if (cachedConnection && mongoose.connection.readyState === 1) {
    return cachedConnection
  }

  const uri = process.env.MONGODB_URI
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is missing')
  }

  cachedConnection = await mongoose.connect(uri)
  if (typeof seedDefaultAdmins === 'function') {
    await seedDefaultAdmins()
  }
  return cachedConnection
}

export default async function handler(req: Request, res: Response) {
  try {
    await connectToDatabase()
  } catch (err: any) {
    return res.status(500).json({ error: `Database connection failed: ${err.message}` })
  }

  return app(req, res)
}
