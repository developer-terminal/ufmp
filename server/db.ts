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
    maxPoolSize: 25,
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
  const { Student, Payment, User, ActivityLog, Clearance, EditRequest } = await import('./models.js')

  // Drop legacy non-unique sdmId index if it exists
  try {
    await Student.collection.dropIndex('sdmId_1')
  } catch {
    /* previous non-unique index may not exist */
  }

  const safeCreate = (promise: Promise<unknown>, label: string) =>
    promise.catch((err: Error) => console.warn(`[db] index warning (${label}):`, err.message))

  await Promise.all([
    // ── Student ────────────────────────────────────────────────────────────────
    safeCreate(
      Student.collection.createIndex(
        { sdmId: 1 },
        { unique: true, name: 'sdmId_unique', partialFilterExpression: { sdmId: { $type: 'string', $gt: '' } } },
      ),
      'sdmId_unique',
    ),

    // Existing compound scoping indexes
    safeCreate(Student.collection.createIndex({ universityCode: 1, session: 1 }, { name: 'universityCode_session' }), 'universityCode_session'),
    safeCreate(Student.collection.createIndex({ university: 1, session: 1 }, { name: 'university_session' }), 'university_session'),

    // Fee filtering
    safeCreate(Student.collection.createIndex({ pendingFee: 1 }, { name: 'pendingFee' }), 'pendingFee'),
    safeCreate(Student.collection.createIndex({ status: 1, pendingFee: 1 }, { name: 'status_pendingFee' }), 'status_pendingFee'),
    safeCreate(Student.collection.createIndex({ totalFee: 1 }, { name: 'totalFee' }), 'totalFee'),

    // Year / course filtering
    safeCreate(Student.collection.createIndex({ currentYearOfStudy: 1 }, { name: 'currentYearOfStudy' }), 'currentYearOfStudy'),
    safeCreate(Student.collection.createIndex({ course: 1 }, { name: 'course' }), 'course'),
    safeCreate(Student.collection.createIndex({ yearOfStudy: 1 }, { name: 'yearOfStudy' }), 'yearOfStudy'),

    // Name sort (kept for simple sort cases)
    safeCreate(Student.collection.createIndex({ name: 1 }, { name: 'name' }), 'name'),

    // List sort (pagination sort order: srNo ASC + createdAt DESC)
    safeCreate(Student.collection.createIndex({ srNo: 1, createdAt: -1 }, { name: 'student_list_sort' }), 'student_list_sort'),

    // Date-range filtering on createdAt
    safeCreate(Student.collection.createIndex({ createdAt: -1 }, { name: 'student_createdAt' }), 'student_createdAt'),

    // Session standalone (for session-only filter)
    safeCreate(Student.collection.createIndex({ session: 1 }, { name: 'student_session' }), 'student_session'),

    // Text search index: covers name, sdmId, email, phone, counsellor, agentName, branch
    // Weights make sdmId and name matches rank higher
    safeCreate(
      Student.collection.createIndex(
        {
          name: 'text',
          studentName: 'text',
          sdmId: 'text',
          email: 'text',
          phone: 'text',
          counsellor: 'text',
          agentName: 'text',
          branch: 'text',
          branchName: 'text',
        },
        {
          name: 'student_text_search',
          weights: { sdmId: 20, name: 10, studentName: 10, email: 5, phone: 5, counsellor: 2, agentName: 2, branch: 2, branchName: 2 },
          default_language: 'none',
        },
      ),
      'student_text_search',
    ),

    // ── Payment ────────────────────────────────────────────────────────────────
    safeCreate(Payment.collection.createIndex({ studentId: 1, createdAt: -1 }, { name: 'payment_studentId_date' }), 'payment_studentId_date'),

    // ── User ───────────────────────────────────────────────────────────────────
    safeCreate(
      User.collection.createIndex({ studentId: 1 }, { unique: true, sparse: true, name: 'user_studentId_unique' }),
      'user_studentId_unique',
    ),
    safeCreate(User.collection.createIndex({ role: 1 }, { name: 'user_role' }), 'user_role'),

    // ── ActivityLog ────────────────────────────────────────────────────────────
    safeCreate(ActivityLog.collection.createIndex({ createdAt: -1 }, { name: 'activity_createdAt' }), 'activity_createdAt'),
    safeCreate(ActivityLog.collection.createIndex({ action: 1, createdAt: -1 }, { name: 'activity_action_date' }), 'activity_action_date'),

    // ── Clearance ──────────────────────────────────────────────────────────────
    safeCreate(Clearance.collection.createIndex({ createdAt: -1 }, { name: 'clearance_createdAt' }), 'clearance_createdAt'),
    safeCreate(Clearance.collection.createIndex({ studentId: 1, createdAt: -1 }, { name: 'clearance_student_date' }), 'clearance_student_date'),

    // ── EditRequest ────────────────────────────────────────────────────────────
    safeCreate(EditRequest.collection.createIndex({ createdAt: -1 }, { name: 'editrequest_createdAt' }), 'editrequest_createdAt'),
  ])

  console.log('[db] indexes ensured')
}
