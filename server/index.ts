import crypto from 'node:crypto'
import path from 'node:path'
import fs from 'node:fs'
import mongoose from 'mongoose'
import express, { type Request, type Response } from 'express'
import cors from 'cors'
import helmet from 'helmet'
import nodemailer from 'nodemailer'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { env, appPublicOrigin } from './env.js'
import { ensureDbConnected, isDbConnected } from './db.js'
import { errorHandler } from './errors.js'
import {
  authenticate,
  requestLogger,
  requireAuth,
  requirePermission,
  requireUniversityScope,
  requireExportAccess,
  getAuthUser,
} from './middleware.js'
import { signAccessToken } from './authTokens.js'
import type { AuthUser } from './authPermissions.js'
import { authorizeStudentRecord, bumpTokenVersion } from './authAuthorize.js'
import { authenticateLogin, LoginDenied } from './studentLogin.js'
import { consumeLoginAttempt } from './loginRateLimit.js'
import { clearSessionCookie, setSessionCookie } from './sessionCookie.js'
import { requestPasswordReset, resetPasswordWithToken } from './authPasswordReset.js'
import { requestMatchesStudentDoc, canonicalSdmId } from './sdmId.js'
import { User, Student, University, Payment, ActivityLog, SessionBatch, AppSettings, Clearance, EditRequest, StudentNotification } from './models.js'
import { mapDbStudentToFrontend, mapFrontendToDb } from './studentMapper.js'
import {
  applyFeeUpdate,
  deleteStudentDocument,
  findStudentDocument,
  FeeUpdateLog,
} from './feeUpdate.js'
import {
  FEE_TOTALS_REQUEST,
  STUDENT_EDIT_REQUEST,
  approvedOwnedRequestQuery,
  normalizeEditRequestType,
  pendingRequestQuery,
  studentIdsForRequest,
} from './editRequests.js'
import { feeUpdateBodySchema, loginBodySchema, studentBodySchema } from './schemas.js'
import { clampStudyYear, formatStudyYearLabel } from './academicYear.js'
import { parseSession, parseStudyYear } from './importYear.js'
import { importStudentsFromBuffer } from './studentImport.js'
import { importMasterDataFromBuffer } from './masterDataImport.js'
import { isSmtpConfigured, isWhatsAppConfigured, isSmsConfigured, getChannelStatus, sendPendingFeeEmails, sendPendingFeeWhatsApp, toNotifyStudent, buildPendingFeeEmail } from './notify.js'
import {
  listStudents,
  parseStudentListParams,
  buildStudentMatch,
  studentStats,
  exportStudentRows,
  studentsToCsv,
} from './studentQuery.js'
import { studentScopeFilter, managedUniversityCodes, assignUniversityForCreate, universityFieldsForUpdate, catalogFields, normalizeManagedUniversityCodes, normalizeManagedLocations } from './universityScope.js'
import { AUDIT_PERMISSIONS, REPORT_READ_ROLES, STAFF_READ_ROLES } from './authPermissions.js'
import { latestStudentRecordUpdate } from './lastStudentRecordUpdate.js'
import { uploadSingle, persistUploadedFile, publicFileUrl, handleUploadError } from './fileStorage.js'
import { paymentProofToDownloadItem, streamAuthorizedFile } from './fileAccess.js'
import { uploadConfig, ensureUploadDirs } from './uploadConfig.js'

ensureUploadDirs()

/** Login trims the typed password, so a stored password with edge spaces could never be entered again. */
const newPasswordSchema = z.string().min(12).refine(
  (value) => value === value.trim(),
  'Password must not start or end with a space',
)

const isVercel = !!process.env.VERCEL
const app = express()

app.use(helmet())
app.use(cors({ origin: env.CORS_ORIGIN.split(','), credentials: true }))
app.use(express.json({ limit: '5mb' }))
app.use(requestLogger)
app.use('/api', ensureDbConnected)

app.get('/api/health', (_request, response) => {
  const dbOk = isDbConnected()
  response.status(dbOk ? 200 : 503).json({
    status: dbOk ? 'ok' : 'degraded',
    database: dbOk ? 'connected' : 'disconnected',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '0.0.0',
  })
})

app.post('/api/auth/bootstrap-admin', async (request, response, next) => {
  try {
    if (await User.exists({})) return response.status(409).json({ error: 'An administrator already exists' })
    const body = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(12) }).parse(request.body)
    const user = await User.create({
      ...body,
      passwordHash: await bcrypt.hash(body.password, 12),
      role: 'super-admin',
      status: 'active',
      tokenVersion: 0,
    })
    response.status(201).json({ id: user.id, email: user.email, role: user.role })
  } catch (error) { next(error) }
})

app.post('/api/auth/login', async (request, response, next) => {
  try {
    const body = loginBodySchema.parse(request.body)
    const ip = String(request.ip || request.socket.remoteAddress || 'unknown')
    const limited = await consumeLoginAttempt(ip, body.identifier)
    if (!limited.ok) {
      return response.status(429).json({
        error: 'Too many login attempts. Try again later.',
        code: 'RATE_LIMITED',
        retryAfter: limited.retryAfterSec,
      })
    }
    const result = await authenticateLogin(body.identifier, body.password)
    setSessionCookie(response, result.token)
    response.json(result)
  } catch (error) {
    if (error instanceof LoginDenied) {
      return response.status(error.status).json({ error: error.message, code: error.code })
    }
    next(error)
  }
})

app.post('/api/auth/logout', requireAuth, async (_request, response, next) => {
  try {
    await bumpTokenVersion(getAuthUser(response).id)
    clearSessionCookie(response)
    response.json({ ok: true })
  } catch (error) { next(error) }
})

app.post('/api/auth/change-password', requireAuth, async (request, response, next) => {
  try {
    const body = z.object({
      currentPassword: z.string().min(1),
      newPassword: newPasswordSchema,
    }).parse(request.body)
    const authUser = getAuthUser(response)
    const user = await User.findById(authUser.id).select('+passwordHash tokenVersion')
    if (!user?.passwordHash || !await bcrypt.compare(body.currentPassword, user.passwordHash)) {
      return response.status(401).json({ error: 'Current password is incorrect', code: 'AUTH_INVALID' })
    }
    user.passwordHash = await bcrypt.hash(body.newPassword, 12)
    user.tokenVersion = Number(user.tokenVersion || 0) + 1
    user.mustChangePassword = false
    await user.save()
    const token = signAccessToken(user.id, user.tokenVersion)
    setSessionCookie(response, token)
    response.json({ ok: true, token, mustChangePassword: false })
  } catch (error) { next(error) }
})

app.get('/api/auth/me', requireAuth, async (_request, response, next) => {
  try {
    const user = getAuthUser(response)
    response.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      studentId: user.studentId,
      universityId: user.universityId,
      universityCode: user.universityCode,
      universityName: user.universityName,
      managedUniversityCodes: user.role === 'admin' || user.role === 'audit' ? managedUniversityCodes(user) : user.managedUniversityCodes || [],
      managedLocations: user.managedLocations || [],
      mustChangePassword: Boolean(user.mustChangePassword),
      status: user.status,
    })
  } catch (error) { next(error) }
})

app.post('/api/auth/forgot-password', async (request, response, next) => {
  try {
    const body = z.object({ identifier: z.string().min(2) }).parse(request.body)
    const ip = String(request.ip || request.socket.remoteAddress || 'unknown')
    const limited = await consumeLoginAttempt(ip, `reset:${body.identifier}`)
    if (!limited.ok) {
      return response.status(429).json({
        error: 'Too many reset attempts. Try again later.',
        code: 'RATE_LIMITED',
        retryAfter: limited.retryAfterSec,
      })
    }
    response.json(await requestPasswordReset(body.identifier))
  } catch (error) { next(error) }
})

app.post('/api/auth/reset-password', async (request, response, next) => {
  try {
    const body = z.object({
      token: z.string().min(16),
      newPassword: newPasswordSchema,
    }).parse(request.body)
    await resetPasswordWithToken(body.token, body.newPassword)
    response.json({ ok: true })
  } catch (error) {
    const err = error as { status?: number; code?: string; message?: string }
    if (err.status) {
      return response.status(err.status).json({ error: err.message, code: err.code })
    }
    next(error)
  }
})

app.get('/api/universities', authenticate(['admin', 'super-admin', 'university', 'audit']), async (request, response, next) => {
  try {
    const user = getAuthUser(response)
    const filter: Record<string, unknown> = { active: true }
    const catalogView = request.query.catalog === '1' || request.query.catalog === 'true'
    if (user.role === 'university') {
      const code = String(user.universityCode || '').trim()
      if (code) filter.code = code
      else if (user.universityId) filter._id = user.universityId
      else return response.json([])
    } else if (user.role === 'audit') {
      const locations = normalizeManagedLocations(user.managedLocations)
      if (locations.length === 0) return response.json([])
      filter.$or = locations.map((location) => ({ location: new RegExp(`^${location.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }))
    } else if (user.role === 'admin' && !catalogView) {
      const { expandUniversityCodes } = await import('./importUniversities.js')
      const codes = expandUniversityCodes(managedUniversityCodes(user))
      if (codes.length > 0) filter.code = { $in: codes }
    }
    response.json(await University.find(filter).sort({ name: 1 }))
  } catch (error) { next(error) }
})
app.post('/api/universities', authenticate(['admin', 'super-admin']), requirePermission('canManageUniversities'), async (request, response, next) => {
  try { response.status(201).json(await University.create(request.body)) } catch (error) { next(error) }
})
const UNIVERSITY_EDITABLE_FIELDS = ['name', 'code', 'location', 'session', 'currencyNote', 'grandTotal', 'years', 'notes', 'feeCatalogs', 'active'] as const

app.patch('/api/universities/:id', authenticate(['admin', 'super-admin']), requirePermission('canManageUniversities'), async (request, response, next) => {
  try {
    const body = (request.body || {}) as Record<string, unknown>
    const patch: Record<string, unknown> = {}
    for (const key of UNIVERSITY_EDITABLE_FIELDS) {
      if (body[key] !== undefined) patch[key] = body[key]
    }
    const updated = await University.findByIdAndUpdate(request.params.id, { $set: patch }, { new: true, runValidators: true })
    if (!updated) return response.status(404).json({ error: 'University not found', code: 'UNIVERSITY_NOT_FOUND' })
    response.json(updated)
  } catch (error) { next(error) }
})

app.get('/api/admin-users', authenticate(['super-admin']), async (_request, response, next) => {
  try {
    response.json(await User.find({ role: { $in: ['admin', 'super-admin', 'audit'] } }).sort({ createdAt: -1 }))
  } catch (error) { next(error) }
})

app.post('/api/admin-users', authenticate(['super-admin']), async (request, response, next) => {
  try {
    const { name, email, password, role, permissions, managedUniversityCodes: managedCodes, managedLocations } = request.body
    if (!name || !email || !password) {
      return response.status(400).json({ error: 'Name, email, and password are required' })
    }
    if (String(password).trim().length < MIN_ADMIN_SET_PASSWORD_LENGTH) {
      return response.status(400).json({ error: `Password must be at least ${MIN_ADMIN_SET_PASSWORD_LENGTH} characters` })
    }
    const nextRole = role === 'super-admin' || role === 'audit' ? role : 'admin'
    if (nextRole === 'audit') {
      const locations = normalizeManagedLocations(managedLocations)
      if (locations.length === 0) {
        return response.status(400).json({ error: 'Select at least one country/location for this audit user' })
      }
      const user = await User.create({
        name: String(name).trim(),
        email: String(email).toLowerCase().trim(),
        passwordHash: await bcrypt.hash(String(password).trim(), 12),
        role: 'audit',
        permissions: { ...AUDIT_PERMISSIONS },
        status: 'active',
        managedLocations: locations,
        managedUniversityCodes: [],
      })
      return response.status(201).json(user)
    }
    const user = await User.create({
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      passwordHash: await bcrypt.hash(String(password).trim(), 12),
      role: nextRole,
      permissions: permissions || {
        canEditStudents: true,
        canUpdateFees: true,
        canDeleteStudents: true,
        canManageUniversities: true,
        canViewReports: true,
        canProcessClearance: true,
      },
      status: 'active',
      managedUniversityCodes: normalizeManagedUniversityCodes(managedCodes),
    })
    response.status(201).json(user)
  } catch (error) { next(error) }
})

app.patch('/api/admin-users/:id', authenticate(['super-admin']), async (request, response, next) => {
  try {
    const existing = await User.findById(request.params.id)
    if (!existing || !['admin', 'super-admin', 'audit'].includes(String(existing.role))) {
      return response.status(404).json({ error: 'User not found' })
    }
    const { name, email, password, role, permissions, status, managedUniversityCodes: managedCodes, managedLocations } = request.body
    if (password && String(password).trim().length < MIN_ADMIN_SET_PASSWORD_LENGTH) {
      return response.status(400).json({ error: `Password must be at least ${MIN_ADMIN_SET_PASSWORD_LENGTH} characters` })
    }
    const actor = getAuthUser(response)
    const demotesOrDeactivates = (role !== undefined && role !== 'super-admin') || status === 'inactive' || status === 'suspended'
    if (existing.role === 'super-admin' && demotesOrDeactivates) {
      if (String(existing._id) === actor.id) {
        return response.status(409).json({ error: 'You cannot demote or deactivate your own super-admin account' })
      }
      if (await isLastActiveSuperAdmin(existing)) {
        return response.status(409).json({ error: 'At least one active super-admin must remain' })
      }
    }
    const updateData: Record<string, any> = {}
    if (name) updateData.name = String(name).trim()
    if (email) updateData.email = String(email).toLowerCase().trim()
    if (role === 'super-admin' || role === 'admin' || role === 'audit') updateData.role = role
    if (status) updateData.status = status
    const nextRole = updateData.role || existing.role
    if (nextRole === 'audit') {
      const locations = managedLocations !== undefined
        ? normalizeManagedLocations(managedLocations)
        : normalizeManagedLocations(existing.managedLocations)
      if (locations.length === 0) {
        return response.status(400).json({ error: 'Select at least one country/location for this audit user' })
      }
      updateData.managedLocations = locations
      updateData.permissions = { ...AUDIT_PERMISSIONS }
      updateData.managedUniversityCodes = []
    } else {
      if (permissions) updateData.permissions = permissions
      if (managedCodes !== undefined) updateData.managedUniversityCodes = normalizeManagedUniversityCodes(managedCodes)
    }
    if (password && String(password).trim()) {
      updateData.passwordHash = await bcrypt.hash(String(password).trim(), 12)
    }
    const updateOps: Record<string, unknown> = { $set: updateData }
    if ((password && String(password).trim()) || status === 'inactive') {
      updateOps.$inc = { tokenVersion: 1 }
    }
    const updated = await User.findByIdAndUpdate(request.params.id, updateOps, { new: true })
    if (!updated) return response.status(404).json({ error: 'User not found' })
    response.json(updated)
  } catch (error) { next(error) }
})

app.delete('/api/admin-users/:id', authenticate(['super-admin']), async (request, response, next) => {
  try {
    const target = await User.findById(request.params.id)
    if (!target || !['admin', 'super-admin', 'audit'].includes(String(target.role))) {
      return response.status(404).json({ error: 'User not found' })
    }
    if (String(target._id) === getAuthUser(response).id) {
      return response.status(409).json({ error: 'You cannot delete your own account' })
    }
    if (target.role === 'super-admin' && await isLastActiveSuperAdmin(target)) {
      return response.status(409).json({ error: 'At least one active super-admin must remain' })
    }
    await User.findByIdAndDelete(target._id)
    response.json({ success: true })
  } catch (error) { next(error) }
})

app.get('/api/university-users', authenticate(['super-admin']), async (_request, response, next) => {
  try {
    response.json(await User.find({ role: 'university' }).sort({ createdAt: -1 }))
  } catch (error) { next(error) }
})

app.post('/api/university-users', authenticate(['super-admin']), async (request, response, next) => {
  try {
    const { name, email, password, universityId, universityCode, universityName, status } = request.body
    if (!name || !email || !password) {
      return response.status(400).json({ error: 'Name, email, and password are required' })
    }
    if (!universityCode && !universityName && !universityId) {
      return response.status(400).json({ error: 'Link the user to a university (code or name required)' })
    }
    if (String(password).trim().length < MIN_ADMIN_SET_PASSWORD_LENGTH) {
      return response.status(400).json({ error: `Password must be at least ${MIN_ADMIN_SET_PASSWORD_LENGTH} characters` })
    }
    const user = await User.create({
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      passwordHash: await bcrypt.hash(String(password).trim(), 12),
      role: 'university',
      universityId: universityId ? String(universityId) : undefined,
      universityCode: universityCode ? String(universityCode).toUpperCase().trim() : undefined,
      universityName: universityName ? String(universityName).trim() : undefined,
      status: status === 'inactive' ? 'inactive' : 'active',
      permissions: { readOnly: true },
    })
    response.status(201).json(user)
  } catch (error) { next(error) }
})

app.patch('/api/university-users/:id', authenticate(['super-admin']), async (request, response, next) => {
  try {
    const existing = await User.findById(request.params.id)
    if (!existing || existing.role !== 'university') {
      return response.status(404).json({ error: 'University user not found' })
    }
    const { name, email, password, universityId, universityCode, universityName, status } = request.body
    if (password && String(password).trim().length < MIN_ADMIN_SET_PASSWORD_LENGTH) {
      return response.status(400).json({ error: `Password must be at least ${MIN_ADMIN_SET_PASSWORD_LENGTH} characters` })
    }
    const updateData: Record<string, unknown> = {}
    if (name) updateData.name = String(name).trim()
    if (email) updateData.email = String(email).toLowerCase().trim()
    if (status) updateData.status = status
    if (universityId !== undefined) updateData.universityId = universityId ? String(universityId) : undefined
    if (universityCode !== undefined) updateData.universityCode = universityCode ? String(universityCode).toUpperCase().trim() : undefined
    if (universityName !== undefined) updateData.universityName = universityName ? String(universityName).trim() : undefined
    if (password && String(password).trim()) {
      updateData.passwordHash = await bcrypt.hash(String(password).trim(), 12)
    }
    const updateOps: Record<string, unknown> = { $set: updateData }
    if ((password && String(password).trim()) || status === 'inactive') {
      updateOps.$inc = { tokenVersion: 1 }
    }
    const updated = await User.findByIdAndUpdate(request.params.id, updateOps, { new: true })
    response.json(updated)
  } catch (error) { next(error) }
})

app.delete('/api/university-users/:id', authenticate(['super-admin']), async (request, response, next) => {
  try {
    const existing = await User.findById(request.params.id)
    if (!existing || existing.role !== 'university') {
      return response.status(404).json({ error: 'University user not found' })
    }
    await User.findByIdAndDelete(request.params.id)
    response.json({ success: true })
  } catch (error) { next(error) }
})

function scopedStudentFilter(_request: Request, response: Response) {
  const authUser = getAuthUser(response)
  return { authUser, scopeFilter: studentScopeFilter(authUser) }
}

async function loadAuthorizedStudent(request: Request, response: Response) {
  const user = getAuthUser(response)
  if (user.role === 'student') {
    const own = user.studentId
      ? await findStudentDocument(Student, String(user.studentId))
      : null
    const requested = String(request.params.id || 'me')
    if (requested !== 'me' && !requestMatchesStudentDoc(requested, own as Record<string, unknown> | null)) {
      return {
        user,
        doc: null,
        access: { ok: false as const, status: 404 as const, error: 'Student not found', code: 'STUDENT_NOT_FOUND' },
      }
    }
    return { user, doc: own, access: authorizeStudentRecord(user, own as Record<string, unknown> | null) }
  }
  const id = String(request.params.id)
  const doc = await findStudentDocument(Student, id)
  const access = authorizeStudentRecord(user, doc as Record<string, unknown> | null)
  return { user, doc, access }
}

/**
 * Non-super-admin staff may change a student only with an approved edit request, and each approval
 * covers exactly one accepted change. The claim is atomic (findOneAndUpdate), so two concurrent edits
 * cannot both spend the same approval. If the request then ends in an error response, the claim is
 * released so the admin can retry without asking again.
 */
async function claimStudentEditApproval(user: AuthUser, doc: Record<string, unknown>, response: Response): Promise<boolean> {
  if (user.role === 'super-admin') return true
  const claimed = await EditRequest.findOneAndUpdate(
    approvedOwnedRequestQuery({
      requestedById: user.id,
      requestType: STUDENT_EDIT_REQUEST,
      studentIds: studentIdsForRequest(doc),
    }),
    { $set: { status: 'used' } },
    { new: true },
  )
  if (!claimed) return false
  const claimId = claimed._id
  // Release the claim before any error body reaches the client, so an immediate retry never sees it spent.
  const sendJson = response.json.bind(response)
  response.json = ((body: unknown) => {
    if (response.statusCode < 400) return sendJson(body)
    return EditRequest.updateOne({ _id: claimId, status: 'used' }, { $set: { status: 'approved' } })
      .catch(() => undefined)
      .then(() => sendJson(body))
  }) as typeof response.json
  return true
}

const EDIT_NOT_APPROVED_MESSAGE = 'Super Admin must approve your edit request first. Only the admin who requested access can edit this student.'

/** Minimum length enforced for every password an admin sets on another account. */
const MIN_ADMIN_SET_PASSWORD_LENGTH = 12

/** True when no other active super-admin exists, i.e. removing/demoting `target` would lock the portal out. */
async function isLastActiveSuperAdmin(target: { _id: unknown }): Promise<boolean> {
  const others = await User.countDocuments({ role: 'super-admin', status: 'active', _id: { $ne: target._id } })
  return others === 0
}

function paymentDocuments(payments: Array<{ _id?: unknown; receiptNo?: string; proof?: { fileName?: string; filePath?: string; fileId?: string; mimeType?: string } }>) {
  return payments
    .map((payment) => paymentProofToDownloadItem(payment))
    .filter(Boolean)
}

app.get('/api/students/last-record-update', authenticate(REPORT_READ_ROLES), async (_request, response, next) => {
  try {
    response.setHeader('Cache-Control', 'no-store')
    response.json(await latestStudentRecordUpdate())
  } catch (error) { next(error) }
})

app.get('/api/students/stats', authenticate(STAFF_READ_ROLES), requireUniversityScope(), async (request, response, next) => {
  try {
    const { scopeFilter } = scopedStudentFilter(request, response)
    const params = parseStudentListParams(request.query as Record<string, unknown>)
    const stats = await studentStats(Student, {
      baseFilter: scopeFilter,
      params,
    })
    response.json(stats)
  } catch (error) { next(error) }
})

app.get('/api/students/export', authenticate(STAFF_READ_ROLES), requireUniversityScope(), requireExportAccess(), async (request, response, next) => {
  try {
    const { scopeFilter } = scopedStudentFilter(request, response)
    const params = parseStudentListParams(request.query as Record<string, unknown>)
    const rows = await exportStudentRows(Student, {
      baseFilter: scopeFilter,
      params,
    })
    const csv = studentsToCsv(rows)
    response.setHeader('Content-Type', 'text/csv; charset=utf-8')
    response.setHeader('Content-Disposition', 'attachment; filename="students.csv"')
    response.send(csv)
  } catch (error) { next(error) }
})

app.get('/api/students', authenticate(STAFF_READ_ROLES), requireUniversityScope(), async (request, response, next) => {
  try {
    const { scopeFilter } = scopedStudentFilter(request, response)
    const params = parseStudentListParams(request.query as Record<string, unknown>)
    const result = await listStudents(Student, {
      baseFilter: scopeFilter,
      params,
    })
    response.json(result)
  } catch (error) { next(error) }
})

app.get('/api/students/me', requireAuth, async (_request, response, next) => {
  try {
    const user = getAuthUser(response)
    if (user.role !== 'student' || !user.studentId) {
      return response.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' })
    }
    const doc = await findStudentDocument(Student, String(user.studentId))
    const access = authorizeStudentRecord(user, doc as Record<string, unknown> | null)
    if (!access.ok || !doc) {
      return response.status(access.ok ? 404 : access.status).json({
        error: access.ok ? 'Student not found' : access.error,
        code: access.ok ? 'STUDENT_NOT_FOUND' : access.code,
      })
    }
    response.json(mapDbStudentToFrontend(doc))
  } catch (error) { next(error) }
})

app.get('/api/students/me/payments', requireAuth, async (_request, response, next) => {
  try {
    const user = getAuthUser(response)
    if (user.role !== 'student' || !user.studentId) {
      return response.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' })
    }
    const doc = await findStudentDocument(Student, String(user.studentId))
    const access = authorizeStudentRecord(user, doc as Record<string, unknown> | null)
    if (!access.ok || !doc) {
      return response.status(404).json({ error: 'Student not found', code: 'STUDENT_NOT_FOUND' })
    }
    response.json(await Payment.find({ studentId: doc._id }).sort({ createdAt: -1 }))
  } catch (error) { next(error) }
})

app.get('/api/students/me/documents', requireAuth, async (_request, response, next) => {
  try {
    const user = getAuthUser(response)
    if (user.role !== 'student' || !user.studentId) {
      return response.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' })
    }
    const doc = await findStudentDocument(Student, String(user.studentId))
    const access = authorizeStudentRecord(user, doc as Record<string, unknown> | null)
    if (!access.ok || !doc) {
      return response.status(404).json({ error: 'Student not found', code: 'STUDENT_NOT_FOUND' })
    }
    const payments = await Payment.find({ studentId: doc._id }).sort({ createdAt: -1 }).lean()
    response.json({ items: paymentDocuments(payments) })
  } catch (error) { next(error) }
})

app.get('/api/students/:id', requireAuth, async (request, response, next) => {
  try {
    const { doc, access } = await loadAuthorizedStudent(request, response)
    if (!access.ok || !doc) return response.status(access.ok ? 404 : access.status).json({
      error: access.ok ? 'Student not found' : access.error,
      code: access.ok ? 'STUDENT_NOT_FOUND' : access.code,
    })
    response.json(mapDbStudentToFrontend(doc))
  } catch (error) { next(error) }
})

app.post('/api/uploads/receipt', authenticate(['admin', 'super-admin']), uploadSingle('receipt'), async (request, response, next) => {
  try {
    if (!request.file) return response.status(400).json({ error: 'Receipt file is required' })
    const studentId = String(request.body?.studentId || '').trim()
    const user = getAuthUser(response)
    if (studentId) {
      const linked = await findStudentDocument(Student, studentId)
      const access = authorizeStudentRecord(user, linked as Record<string, unknown> | null)
      if (!access.ok) return response.status(access.status).json({ error: access.error, code: access.code })
    }
    const stored = await persistUploadedFile({
      buffer: request.file.buffer,
      originalName: request.file.originalname,
      declaredMime: request.file.mimetype,
      studentId: studentId || undefined,
      uploadedBy: user.id,
      category: 'receipt',
    })
    response.status(201).json({
      fileId: String(stored._id),
      url: publicFileUrl(String(stored._id)),
      fileName: stored.originalName,
      mimeType: stored.mimeType,
    })
  } catch (error) { handleUploadError(error, response, next) }
})

app.get('/api/files/:id', requireAuth, async (request, response, next) => {
  try {
    await streamAuthorizedFile(getAuthUser(response), String(request.params.id), response)
  } catch (error) { next(error) }
})

app.post('/api/students', authenticate(['admin', 'super-admin']), requirePermission('canEditStudents'), async (request, response, next) => {
  try {
    studentBodySchema.parse(request.body)
    const user = getAuthUser(response)
    const assigned = assignUniversityForCreate(user, request.body)
    if (!assigned.ok) {
      return response.status(assigned.status).json({ error: assigned.error, code: assigned.code })
    }
    const payload = {
      ...mapFrontendToDb(request.body),
      ...catalogFields(assigned.university),
    }
    if (payload.sdmId) {
      const existing = await findStudentDocument(Student, String(payload.sdmId))
      if (existing) {
        return response.status(409).json({ error: 'This SDM ID is already assigned to another student' })
      }
    }
    const created = await Student.create(payload)
    response.status(201).json(mapDbStudentToFrontend(created.toObject()))
  } catch (error) { next(error) }
})

const IMPORT_FILE_EXT = new Set(['.csv', '.xlsx', '.xls'])

app.post(
  '/api/students/import',
  authenticate(['admin', 'super-admin']),
  requirePermission('canEditStudents'),
  uploadSingle('file'),
  async (request, response, next) => {
    try {
      const file = (request as Request & { file?: Express.Multer.File }).file
      if (!file?.buffer?.length) {
        return response.status(400).json({ error: 'Choose a CSV or Excel file to import.' })
      }
      const originalName = String(file.originalname || 'students.csv')
      const ext = path.extname(originalName).toLowerCase()
      if (!IMPORT_FILE_EXT.has(ext)) {
        return response.status(400).json({ error: 'File must be .csv, .xlsx, or .xls' })
      }

      const user = getAuthUser(response)
      const assigned = assignUniversityForCreate(user, {
        university: request.body?.university,
        universityCode: request.body?.universityCode,
        universityId: request.body?.universityId,
      })
      if (!assigned.ok) {
        return response.status(assigned.status).json({ error: assigned.error, code: assigned.code })
      }

      const sessionParsed = parseSession(String(request.body?.session || ''))
      if (!sessionParsed.ok) {
        return response.status(400).json({ error: 'Select a valid admission session.' })
      }
      if (!sessionParsed.session) {
        return response.status(400).json({ error: 'Select a valid admission session.' })
      }

      const yearNumber = parseStudyYear(String(request.body?.year || ''))
      if (!yearNumber) {
        return response.status(400).json({ error: 'Select a valid year of study (1–6).' })
      }

      const dryRun = ['1', 'true', 'yes'].includes(String(request.body?.dryRun || '').trim().toLowerCase())
      const report = await importStudentsFromBuffer(file.buffer, {
        mode: dryRun ? 'dry-run' : 'upsert',
        universityCode: assigned.university.code,
        session: sessionParsed.session,
        year: String(clampStudyYear(yearNumber)),
        applyPlacement: true,
        sourceFileName: originalName,
        actor: user.name || user.email || 'admin',
        actorEmail: user.email || '',
      })

      response.json({
        ...report,
        university: assigned.university.name,
        session: sessionParsed.session,
        year: formatStudyYearLabel(clampStudyYear(yearNumber)),
        invalidRows: report.invalidRows.slice(0, 50),
        missingRequired: report.missingRequired.slice(0, 50),
        warnings: report.warnings.slice(0, 50),
        wouldChange: report.wouldChange.slice(0, 50),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      if (message && /header row|Worksheet|Unknown --university|Could not find/i.test(message)) {
        return response.status(400).json({ error: message })
      }
      handleUploadError(error, response, next)
    }
  },
)

app.post(
  '/api/students/master-import',
  authenticate(['admin', 'super-admin']),
  requirePermission('canEditStudents'),
  uploadSingle('file'),
  async (request, response, next) => {
    try {
      const file = (request as Request & { file?: Express.Multer.File }).file
      if (!file?.buffer?.length) {
        return response.status(400).json({ error: 'Choose a CSV or Excel file to import.' })
      }
      const originalName = String(file.originalname || 'master-data.csv')
      const ext = path.extname(originalName).toLowerCase()
      if (!IMPORT_FILE_EXT.has(ext)) {
        return response.status(400).json({ error: 'File must be .csv, .xlsx, or .xls' })
      }

      const user = getAuthUser(response)
      let universityCode: string | undefined
      const universityBody = String(request.body?.university || request.body?.universityCode || '').trim()
      if (universityBody) {
        const assigned = assignUniversityForCreate(user, {
          university: request.body?.university,
          universityCode: request.body?.universityCode,
          universityId: request.body?.universityId,
        })
        if (!assigned.ok) {
          return response.status(assigned.status).json({ error: assigned.error, code: assigned.code })
        }
        universityCode = assigned.university.code
      }

      let session: string | undefined
      const sessionRaw = String(request.body?.session || '').trim()
      if (sessionRaw) {
        const sessionParsed = parseSession(sessionRaw)
        if (!sessionParsed.ok || !sessionParsed.session) {
          return response.status(400).json({ error: 'Select a valid admission session.' })
        }
        session = sessionParsed.session
      }

      let year: string | undefined
      const yearRaw = String(request.body?.year || '').trim()
      if (yearRaw) {
        const yearNumber = parseStudyYear(yearRaw)
        if (!yearNumber) {
          return response.status(400).json({ error: 'Select a valid year of study (1–6).' })
        }
        year = String(clampStudyYear(yearNumber))
      }

      const dryRun = ['1', 'true', 'yes'].includes(String(request.body?.dryRun || '').trim().toLowerCase())
      const fromIndex = Number(request.body?.fromIndex)
      const limit = Number(request.body?.limit)
      const report = await importMasterDataFromBuffer(file.buffer, {
        dryRun,
        universityCode,
        session,
        year,
        sourceFileName: originalName,
        actor: user.name || user.email || 'admin',
        actorEmail: user.email || '',
        actorId: user.id,
        fromIndex: Number.isFinite(fromIndex) ? fromIndex : 0,
        limit: Number.isFinite(limit) && limit > 0 ? limit : undefined,
      })

      response.json({
        ...report,
        invalidRows: report.invalidRows.slice(0, 50),
        warnings: report.warnings.slice(0, 50),
        errors: report.errors.slice(0, 50),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      if (message && /header row|Worksheet|Unknown university|Could not find/i.test(message)) {
        return response.status(400).json({ error: message })
      }
      handleUploadError(error, response, next)
    }
  },
)

/** Notification channel configuration status. */
app.get('/api/notify/channels', authenticate(['admin', 'super-admin']), (_request, response) => {
  response.json(getChannelStatus())
})

/** Count matching students for select-all notify preview. */
app.post('/api/students/notify-count', authenticate(['admin', 'super-admin']), requirePermission('canUpdateFees'), async (request, response, next) => {
  try {
    const { scopeFilter } = scopedStudentFilter(request, response)
    const filterParams = request.body?.filterParams
    let match = scopeFilter
    if (filterParams) {
      const parsed = parseStudentListParams(filterParams)
      const filterMatch = buildStudentMatch(parsed)
      match = Object.keys(filterMatch).length ? { $and: [scopeFilter, filterMatch] } : scopeFilter
    }
    const count = await Student.countDocuments({ ...match, pendingFee: { $gt: 0 } })
    response.json({ count })
  } catch (error) { next(error) }
})

/** Bulk notify selected students about pending fees (email, SMS, WhatsApp). Max 50; 24h cooldown. */
app.post('/api/students/notify', authenticate(['admin', 'super-admin']), requirePermission('canUpdateFees'), async (request, response, next) => {
  try {
    const NOTIFY_BATCH_LIMIT = 50
    const COOLDOWN_MS = 24 * 60 * 60 * 1000
    const cooldownCutoff = new Date(Date.now() - COOLDOWN_MS)
    const notInCooldown = {
      $or: [
        { lastFeeReminderAt: { $exists: false } },
        { lastFeeReminderAt: null },
        { lastFeeReminderAt: { $lte: cooldownCutoff } },
      ],
    }

    const selectAll = Boolean(request.body?.selectAll)
    const studentIds = Array.isArray(request.body?.studentIds)
      ? request.body.studentIds.map((id: unknown) => String(id)).filter(Boolean)
      : []
    const channels: string[] = Array.isArray(request.body?.channels)
      ? request.body.channels.map((c: unknown) => String(c).toLowerCase())
      : ['email']
    const note = request.body?.note ? String(request.body.note).slice(0, 500) : undefined
    const { authUser, scopeFilter } = scopedStudentFilter(request, response)

    const wantEmail = channels.includes('email')
    const wantSms = channels.includes('sms')
    const wantWhatsapp = channels.includes('whatsapp')
    if (!wantEmail && !wantSms && !wantWhatsapp) {
      return response.status(400).json({ error: 'Choose email, SMS, and/or WhatsApp' })
    }

    if (wantSms) {
      const smsConfigured = Boolean(env.SMS_PROVIDER && env.SMS_API_KEY)
      if (!smsConfigured) {
        return response.status(400).json({
          error: 'SMS provider is not configured. Set SMS_PROVIDER and SMS_API_KEY in environment variables.',
          code: 'SMS_NOT_CONFIGURED',
        })
      }
      // No SMS dispatch exists in notify.ts yet. Refuse explicitly instead of reporting success with zero messages.
      return response.status(501).json({
        error: 'SMS reminders are not implemented yet. Choose email and/or WhatsApp.',
        code: 'SMS_NOT_IMPLEMENTED',
      })
    }

    let docs: any[]
    let cooldownSkipped = 0
    if (selectAll) {
      const filterParams = request.body?.filterParams
      let match = scopeFilter
      if (filterParams) {
        const parsed = parseStudentListParams(filterParams)
        const filterMatch = buildStudentMatch(parsed)
        match = Object.keys(filterMatch).length ? { $and: [scopeFilter, filterMatch] } : scopeFilter
      }
      const pendingMatch = { ...match, pendingFee: { $gt: 0 } }
      const eligibleMatch = { $and: [pendingMatch, notInCooldown] }
      const [eligible, cooled] = await Promise.all([
        Student.find(eligibleMatch).limit(NOTIFY_BATCH_LIMIT).lean(),
        Student.countDocuments({
          $and: [
            pendingMatch,
            {
              lastFeeReminderAt: { $gt: cooldownCutoff },
            },
          ],
        }),
      ])
      docs = eligible
      cooldownSkipped = cooled
    } else {
      if (studentIds.length === 0) {
        return response.status(400).json({ error: 'Select at least one student' })
      }
      if (studentIds.length > NOTIFY_BATCH_LIMIT) {
        return response.status(400).json({
          error: `You can notify at most ${NOTIFY_BATCH_LIMIT} students at once`,
          code: 'NOTIFY_BATCH_LIMIT',
        })
      }

      const objectIds = studentIds.filter((id: string) => /^[a-f\d]{24}$/i.test(id))
      const otherIds = studentIds.filter((id: string) => !/^[a-f\d]{24}$/i.test(id))
      const orClauses: Record<string, unknown>[] = []
      if (objectIds.length) orClauses.push({ _id: { $in: objectIds } })
      if (otherIds.length) {
        orClauses.push({ sdmId: { $in: otherIds } })
        orClauses.push({ sdmId: { $in: otherIds.map((id: string) => id.replace(/^rus-sdm-/i, '')) } })
      }
      if (orClauses.length === 0) {
        return response.status(400).json({ error: 'No valid student ids' })
      }
      const selected = await Student.find({
        $and: [scopeFilter, { $or: orClauses }],
      }).limit(NOTIFY_BATCH_LIMIT).lean()

      docs = []
      for (const doc of selected) {
        const last = doc.lastFeeReminderAt ? new Date(doc.lastFeeReminderAt).getTime() : 0
        if (last && last > cooldownCutoff.getTime()) {
          cooldownSkipped += 1
          continue
        }
        docs.push(doc)
      }
    }

    if (docs.length === 0) {
      return response.json({
        smtpConfigured: isSmtpConfigured(),
        whatsappConfigured: isWhatsAppConfigured(),
        smsConfigured: isSmsConfigured(),
        requested: selectAll ? 0 : studentIds.length,
        matched: 0,
        sent: 0,
        failed: 0,
        skipped: cooldownSkipped,
        cooldownSkipped,
        notifiedInApp: 0,
        emailResults: [],
        whatsappResults: [],
        message: cooldownSkipped > 0
          ? 'All selected students were notified within the last 24 hours.'
          : 'No eligible students to notify.',
      })
    }

    const notifyStudents = docs.map((doc) => toNotifyStudent(doc as Record<string, unknown>))
    const emailResults = wantEmail
      ? await sendPendingFeeEmails(notifyStudents, note)
      : []

    const smsResults: Array<{ id: string; phone: string; status: 'sent' | 'skipped' | 'failed'; error?: string }> = []

    const whatsappResults = wantWhatsapp
      ? await sendPendingFeeWhatsApp(notifyStudents, note)
      : []

    // Always create in-app notifications so students see fee reminders on dashboard
    const notificationDocs = notifyStudents
      .filter((s) => Number(s.pendingFee) > 0)
      .map((s) => {
        const mail = buildPendingFeeEmail(s, note)
        return {
          studentId: s.id,
          sdmId: s.sdmId || '',
          title: mail.subject,
          message: mail.text,
          type: 'warning' as const,
          kind: 'fee_reminder',
          amount: Number(s.pendingFee) || 0,
          currency: s.currency || 'USD',
          note: note || '',
          read: false,
          date: new Date().toISOString(),
        }
      })

    if (notificationDocs.length > 0) {
      await StudentNotification.insertMany(notificationDocs)
    }

    // Start the 24h cooldown only for students who were actually sent a message on some channel.
    const deliveredIds = new Set(
      [...emailResults, ...whatsappResults].filter((r) => r.status === 'sent').map((r) => String(r.id)),
    )
    const remindedIds = docs.map((d) => d._id).filter((id) => id && deliveredIds.has(String(id)))
    if (remindedIds.length > 0) {
      await Student.updateMany(
        { _id: { $in: remindedIds } },
        { $set: { lastFeeReminderAt: new Date() } },
      )
    }

    const allResults = [...emailResults, ...smsResults, ...whatsappResults]
    const sent = allResults.filter((r) => r.status === 'sent').length
    const failed = allResults.filter((r) => r.status === 'failed').length
    const skipped = allResults.filter((r) => r.status === 'skipped').length + cooldownSkipped

    const admin = await User.findById(authUser.id).select('name email').lean()
    await ActivityLog.create({
      id: `act-${Date.now()}`,
      adminName: admin?.name || 'Administrator',
      adminEmail: admin?.email || '',
      action: 'NOTIFY_STUDENTS',
      description: `Bulk notify (${channels.join('+')}): ${sent} sent, ${failed} failed, ${skipped} skipped (${cooldownSkipped} in 24h cooldown), ${notificationDocs.length} in-app for ${notifyStudents.length} student(s)${selectAll ? ' [select-all]' : ''}`,
      timestamp: new Date().toISOString(),
      meta: {
        channels,
        recipientCount: notifyStudents.length,
        selectAll,
        sent,
        failed,
        skipped,
        cooldownSkipped,
        inApp: notificationDocs.length,
        batchLimit: NOTIFY_BATCH_LIMIT,
      },
    })

    response.json({
      smtpConfigured: isSmtpConfigured(),
      whatsappConfigured: isWhatsAppConfigured(),
      smsConfigured: isSmsConfigured(),
      requested: selectAll ? notifyStudents.length : studentIds.length,
      matched: notifyStudents.length,
      sent,
      failed,
      skipped,
      cooldownSkipped,
      notifiedInApp: notificationDocs.length,
      emailResults,
      whatsappResults,
    })
  } catch (error) { next(error) }
})

app.patch('/api/students/:id', authenticate(['admin', 'super-admin']), requirePermission('canEditStudents'), async (request, response, next) => {
  try {
    studentBodySchema.parse(request.body)
    const { user, doc, access } = await loadAuthorizedStudent(request, response)
    if (!access.ok || !doc) {
      return response.status(access.ok ? 404 : access.status).json({
        error: access.ok ? 'Student not found' : access.error,
        code: access.ok ? 'STUDENT_NOT_FOUND' : access.code,
      })
    }
    if (!(await claimStudentEditApproval(user, doc as Record<string, unknown>, response))) {
      return response.status(403).json({ error: EDIT_NOT_APPROVED_MESSAGE, code: 'EDIT_NOT_APPROVED' })
    }

    const payload = {
      ...mapFrontendToDb(request.body),
      ...universityFieldsForUpdate(user, request.body, doc as Record<string, unknown>),
    }
    const nextSdm = String(payload.sdmId || '').trim().toLowerCase()
    if (nextSdm && nextSdm !== String((doc as { sdmId?: string }).sdmId || '').trim().toLowerCase()) {
      const clash = await Student.exists({ sdmId: nextSdm, _id: { $ne: doc._id } })
      if (clash) {
        return response.status(409).json({ error: 'This SDM ID is already assigned to another student', code: 'DUPLICATE_SDM_ID' })
      }
    }

    const updated = await Student.findByIdAndUpdate(doc._id, { $set: payload }, { new: true, runValidators: false }).lean()
    if (!updated) return response.status(404).json({ error: 'Student not found', code: 'STUDENT_NOT_FOUND' })
    response.json(mapDbStudentToFrontend(updated))
  } catch (error) { next(error) }
})

/** Manual year change for fail/back cases — freezes auto Aug-10 progression. */
app.patch('/api/students/:id/year', authenticate(['admin', 'super-admin']), requirePermission('canUpdateFees'), async (request, response, next) => {
  try {
    const { calculateAutoYearOfStudy, getBillingAcademicYearLabel } = await import('./academicYear.js')
    const { applyUniversityFeeForStudyYear } = await import('./yearFeeAdvance.js')
    const clearOverride = Boolean(request.body?.clearOverride)
    const addFees = request.body?.addFees !== false
    const reason = String(request.body?.reason || 'Manual year adjustment (fail/back)')
    const { user, doc: target, access } = await loadAuthorizedStudent(request, response)
    if (!access.ok || !target) {
      return response.status(access.ok ? 404 : access.status).json({
        error: access.ok ? 'Student not found' : access.error,
        code: access.ok ? 'STUDENT_NOT_FOUND' : access.code,
      })
    }

    if (!(await claimStudentEditApproval(user, target as unknown as Record<string, unknown>, response))) {
      return response.status(403).json({ error: EDIT_NOT_APPROVED_MESSAGE, code: 'EDIT_NOT_APPROVED' })
    }

    const previousYear = Number(target.currentYearOfStudy) || 0
    let nextYear: number
    let patch: Record<string, unknown>

    if (clearOverride) {
      nextYear = calculateAutoYearOfStudy({
        session: target.session,
        enrollmentYearOfStudy: Number(target.enrollmentYearOfStudy) || 1,
      })
      patch = {
        yearManualOverride: null,
        yearManualReason: '',
        currentYearOfStudy: nextYear,
        yearOfStudy: formatStudyYearLabel(nextYear),
        course: formatStudyYearLabel(nextYear),
      }
    } else {
      nextYear = clampStudyYear(Number(request.body?.year))
      patch = {
        yearManualOverride: nextYear,
        yearManualReason: reason,
        currentYearOfStudy: nextYear,
        yearOfStudy: formatStudyYearLabel(nextYear),
        course: formatStudyYearLabel(nextYear),
      }
    }

    // When year increases, add university fee for that year into Fixed + yearFees
    if (addFees && nextYear > previousYear && previousYear > 0) {
      const feeResult = await applyUniversityFeeForStudyYear(target as unknown as Record<string, unknown>, nextYear, {
        academicYearLabel: getBillingAcademicYearLabel(),
      })
      if (feeResult.applied && feeResult.patch) {
        Object.assign(patch, feeResult.patch)
      }
    }

    const updated = await Student.findByIdAndUpdate(target._id, { $set: patch }, { new: true })
    if (!updated) return response.status(404).json({ error: 'Student not found' })

    const admin = await User.findById(user.id).select('name email').lean()
    const yearLabel = formatStudyYearLabel(Number(updated.currentYearOfStudy) || 1)
    await ActivityLog.create({
      id: `act-${Date.now()}`,
      adminName: admin?.name || 'Administrator',
      adminEmail: admin?.email || '',
      action: clearOverride ? 'RESUME_AUTO_YEAR' : 'MANUAL_YEAR_CHANGE',
      description: clearOverride
        ? `Resumed automatic year for ${updated.name || updated.studentName} (${updated.sdmId}) → ${yearLabel}`
        : `Manually set year to ${yearLabel} for ${updated.name || updated.studentName} (${updated.sdmId}). Reason: ${reason}`,
      timestamp: new Date().toISOString(),
    })

    response.json(mapDbStudentToFrontend(updated.toObject()))
  } catch (error) { next(error) }
})

app.patch('/api/students/:id/fees', authenticate(['admin', 'super-admin']), requirePermission('canUpdateFees'), async (request, response, next) => {
  try {
    const body = feeUpdateBodySchema.parse(request.body)
    const { user, doc, access } = await loadAuthorizedStudent(request, response)
    if (!access.ok || !doc) {
      return response.status(access.ok ? 404 : access.status).json({
        error: access.ok ? 'Student not found' : access.error,
        code: access.ok ? 'STUDENT_NOT_FOUND' : access.code,
      })
    }

    const result = await applyFeeUpdate(
      Student,
      Payment,
      String(doc._id),
      {
        sdmId: body.sdmId,
        academicFee: body.academicFee,
        hostelFee: body.hostelFee,
        messCharges: body.messCharges,
        messOptedIn: body.messOptedIn,
        otac: body.otac,
        otacOptedIn: body.otacOptedIn,
        totalFee: body.totalFee,
        paidFee: body.paidFee,
        currency: body.currency,
        paymentStatus: body.paymentStatus,
        remark: body.remark ?? body.remarks,
        exchangeRate: body.exchangeRate,
        paymentHistory: body.paymentHistory,
        installments: body.installments,
        clientRequestId: body.clientRequestId,
      },
      {
        id: user.id,
        role: user.role,
        name: body.adminName,
        email: body.adminEmail,
        allowTotalsOverride: user.role === 'super-admin' || user.role === 'admin' || Boolean(
          await EditRequest.findOne(approvedOwnedRequestQuery({
            requestedById: user.id,
            requestType: FEE_TOTALS_REQUEST,
            studentIds: studentIdsForRequest(doc as Record<string, unknown>),
          })),
        ),
      },
      studentScopeFilter(user),
    )

    if (!result.ok) {
      return response.status(result.status).json({ error: result.error, code: 'FEE_UPDATE_FAILED' })
    }

    response.json(result.student)
  } catch (error) { next(error) }
})

app.patch('/api/students/:id/passout', authenticate(['admin', 'super-admin']), requirePermission('canEditStudents'), async (request, response, next) => {
  try {
    const { buildPassoutUpdate } = await import('./passout.js')
    const { user, doc, access } = await loadAuthorizedStudent(request, response)
    if (!access.ok || !doc) {
      return response.status(access.ok ? 404 : access.status).json({
        error: access.ok ? 'Student not found' : access.error,
        code: access.ok ? 'STUDENT_NOT_FOUND' : access.code,
      })
    }

    const plain = doc as Record<string, unknown>
    if (!(await claimStudentEditApproval(user, plain, response))) {
      return response.status(403).json({ error: EDIT_NOT_APPROVED_MESSAGE, code: 'EDIT_NOT_APPROVED' })
    }
    const built = buildPassoutUpdate(
      plain,
      'manual',
      { id: user.id, name: user.name },
      { force: true },
    )
    if (!built.ok) {
      return response.status(400).json({ error: built.error, code: 'PASSOUT_NOT_ALLOWED' })
    }

    const updated = await Student.findByIdAndUpdate(
      doc._id,
      { $set: built.patch },
      { new: true, runValidators: false },
    ).lean()
    if (!updated) return response.status(404).json({ error: 'Student not found', code: 'STUDENT_NOT_FOUND' })

    const admin = await User.findById(user.id).select('name email').lean()
    await ActivityLog.create({
      id: `act-${Date.now()}`,
      adminName: admin?.name || user.name || 'Administrator',
      adminEmail: admin?.email || user.email || '',
      action: 'MARK_PASSOUT',
      description: `Marked ${updated.name || updated.studentName} (${updated.sdmId}) as Passed Out (manual).`,
      timestamp: new Date().toISOString(),
    })

    response.json(mapDbStudentToFrontend(updated))
  } catch (error) { next(error) }
})

app.patch('/api/students/:id/status', authenticate(['admin', 'super-admin']), requirePermission('canEditStudents'), async (request, response, next) => {
  try {
    const { buildAcademicStatusUpdate } = await import('./studentStatus.js')
    const { user, doc, access } = await loadAuthorizedStudent(request, response)
    if (!access.ok || !doc) {
      return response.status(access.ok ? 404 : access.status).json({
        error: access.ok ? 'Student not found' : access.error,
        code: access.ok ? 'STUDENT_NOT_FOUND' : access.code,
      })
    }

    if (!(await claimStudentEditApproval(user, doc as Record<string, unknown>, response))) {
      return response.status(403).json({ error: EDIT_NOT_APPROVED_MESSAGE, code: 'EDIT_NOT_APPROVED' })
    }
    const built = buildAcademicStatusUpdate(
      doc as Record<string, unknown>,
      String(request.body?.status || ''),
    )
    if (!built.ok) {
      return response.status(400).json({ error: built.error, code: 'STATUS_NOT_ALLOWED' })
    }

    const updated = await Student.findByIdAndUpdate(
      doc._id,
      { $set: built.patch },
      { new: true, runValidators: false },
    ).lean()
    if (!updated) return response.status(404).json({ error: 'Student not found', code: 'STUDENT_NOT_FOUND' })

    const admin = await User.findById(user.id).select('name email').lean()
    await ActivityLog.create({
      id: `act-${Date.now()}`,
      adminName: admin?.name || user.name || 'Administrator',
      adminEmail: admin?.email || user.email || '',
      action: 'MARK_STUDENT_STATUS',
      description: `Marked ${updated.name || updated.studentName} (${updated.sdmId}) as ${built.patch.status}.`,
      timestamp: new Date().toISOString(),
    })

    response.json(mapDbStudentToFrontend(updated))
  } catch (error) { next(error) }
})

app.delete('/api/students/:id', authenticate(['admin', 'super-admin']), requirePermission('canDeleteStudents'), async (request, response, next) => {
  try {
    const { doc, access } = await loadAuthorizedStudent(request, response)
    if (!access.ok || !doc) {
      return response.status(access.ok ? 404 : access.status).json({
        error: access.ok ? 'Student not found' : access.error,
        code: access.ok ? 'STUDENT_NOT_FOUND' : access.code,
      })
    }
    const deleted = await deleteStudentDocument(Student, String(doc._id))
    if (!deleted) return response.status(404).json({ error: 'Student not found', code: 'STUDENT_NOT_FOUND' })
    response.json({ success: true })
  } catch (error) { next(error) }
})

app.get('/api/students/:id/payments', requireAuth, async (request, response, next) => {
  try {
    const { doc, access } = await loadAuthorizedStudent(request, response)
    if (!access.ok || !doc) {
      return response.status(access.ok ? 404 : access.status).json({
        error: access.ok ? 'Student not found' : access.error,
        code: access.ok ? 'STUDENT_NOT_FOUND' : access.code,
      })
    }
    response.json(await Payment.find({ studentId: doc._id }).sort({ createdAt: -1 }))
  } catch (error) { next(error) }
})

app.get('/api/students/:id/documents', requireAuth, async (request, response, next) => {
  try {
    const { doc, access } = await loadAuthorizedStudent(request, response)
    if (!access.ok || !doc) {
      return response.status(access.ok ? 404 : access.status).json({
        error: access.ok ? 'Student not found' : access.error,
        code: access.ok ? 'STUDENT_NOT_FOUND' : access.code,
      })
    }
    const payments = await Payment.find({ studentId: doc._id }).sort({ createdAt: -1 }).lean()
    response.json({ items: paymentDocuments(payments) })
  } catch (error) { next(error) }
})

app.post('/api/students/:id/payments', authenticate(['admin', 'super-admin']), requirePermission('canUpdateFees'), uploadSingle('proof'), async (request, response, next) => {
  try {
    const { doc: student, access } = await loadAuthorizedStudent(request, response)
    if (!access.ok || !student) {
      return response.status(access.ok ? 404 : access.status).json({
        error: access.ok ? 'Student not found' : access.error,
        code: access.ok ? 'STUDENT_NOT_FOUND' : access.code,
      })
    }

    let proof: { fileName: string; fileId: string; mimeType: string } | undefined
    if (request.file) {
      const stored = await persistUploadedFile({
        buffer: request.file.buffer,
        originalName: request.file.originalname,
        declaredMime: request.file.mimetype,
        studentId: String(student._id),
        uploadedBy: getAuthUser(response).id,
        category: 'payment_proof',
      })
      proof = {
        fileName: stored.originalName,
        fileId: String(stored._id),
        mimeType: stored.mimeType,
      }
    }

    const amountUsd = request.body.amountUsd ? Number(request.body.amountUsd) : undefined
    const exchangeRate = request.body.exchangeRate ? Number(request.body.exchangeRate) : undefined
    const amountInr = amountUsd && exchangeRate ? Math.round(amountUsd * exchangeRate) : Number(request.body.amountInr)

    const payment = await Payment.create({
      studentId: student._id,
      receiptNo: `RCP-${Date.now()}`,
      amountUsd,
      exchangeRate,
      amountInr,
      mode: request.body.mode || 'Quick',
      status: request.body.status ?? 'success',
      proof,
      collectedBy: response.locals.user?.id,
      description: request.body.description,
    })
    response.status(201).json(payment)
  } catch (error) { handleUploadError(error, response, next) }
})

app.get('/api/activities', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const query: Record<string, unknown> = {}
    const fromDate = String(request.query.fromDate || '').trim()
    const toDate = String(request.query.toDate || '').trim()
    if (fromDate || toDate) {
      const dateFilter: Record<string, Date> = {}
      if (fromDate) {
        const d = new Date(fromDate)
        if (Number.isNaN(d.getTime())) return response.status(400).json({ error: 'Invalid fromDate' })
        d.setHours(0, 0, 0, 0)
        dateFilter.$gte = d
      }
      if (toDate) {
        const d = new Date(toDate)
        if (Number.isNaN(d.getTime())) return response.status(400).json({ error: 'Invalid toDate' })
        d.setHours(23, 59, 59, 999)
        dateFilter.$lte = d
      }
      if (dateFilter.$gte && dateFilter.$lte && dateFilter.$gte > dateFilter.$lte) {
        return response.status(400).json({ error: 'fromDate must not be after toDate' })
      }
      query.createdAt = dateFilter
    }
    const actionFilter = String(request.query.action || '').trim()
    if (actionFilter) query.action = actionFilter
    response.json(await ActivityLog.find(query).sort({ createdAt: -1 }).limit(500).lean())
  } catch (error) { next(error) }
})

app.get('/api/notifications', requireAuth, async (request, response, next) => {
  try {
    const user = getAuthUser(response)
    let studentId = String(request.query.studentId || '')

    if (user.role === 'student') {
      studentId = String(user.studentId || '')
      if (!studentId) return response.status(400).json({ error: 'No student profile linked' })
    } else if (!studentId) {
      return response.status(400).json({ error: 'studentId is required' })
    } else {
      const doc = await findStudentDocument(Student, studentId)
      const access = authorizeStudentRecord(user, doc as Record<string, unknown> | null)
      if (!access.ok) return response.status(access.status).json({ error: access.error, code: access.code })
    }

    const docs = await StudentNotification.find({ studentId }).sort({ createdAt: -1 }).limit(100).lean()
    response.json(docs.map((doc) => ({
      id: String(doc._id),
      studentId: String(doc.studentId),
      sdmId: doc.sdmId || '',
      title: doc.title,
      message: doc.message,
      type: doc.type || 'warning',
      kind: doc.kind || 'fee_reminder',
      amount: Number(doc.amount || 0),
      currency: doc.currency || 'USD',
      note: doc.note || '',
      read: Boolean(doc.read),
      date: doc.date || doc.createdAt,
    })))
  } catch (error) { next(error) }
})

app.patch('/api/notifications/:id/read', requireAuth, async (request, response, next) => {
  try {
    const user = getAuthUser(response)
    const notification = await StudentNotification.findById(request.params.id)
    if (!notification) return response.status(404).json({ error: 'Notification not found' })

    if (user.role === 'student') {
      if (String(user.studentId || '') !== String(notification.studentId)) {
        return response.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' })
      }
    } else {
      const doc = await findStudentDocument(Student, String(notification.studentId))
      const access = authorizeStudentRecord(user, doc as Record<string, unknown> | null)
      if (!access.ok) return response.status(access.status).json({ error: access.error, code: access.code })
    }

    notification.read = true
    await notification.save()
    response.json({
      id: String(notification._id),
      read: true,
    })
  } catch (error) { next(error) }
})

app.post('/api/notifications/read-all', authenticate(['student']), async (_request, response, next) => {
  try {
    const user = getAuthUser(response)
    const studentId = String(user.studentId || '')
    if (!studentId) return response.status(400).json({ error: 'No student profile linked' })
    const result = await StudentNotification.updateMany({ studentId, read: false }, { $set: { read: true } })
    response.json({ updated: result.modifiedCount || 0 })
  } catch (error) { next(error) }
})

app.post('/api/activities', authenticate(['admin', 'super-admin', 'audit']), async (request, response, next) => {
  try {
    const actor = getAuthUser(response)
    // Always derive identity and IP from the verified server context — never
    // from the request body, to prevent audit log spoofing.
    const log = await ActivityLog.create({
      id: `act-${Date.now()}`,
      adminName: actor.name || 'Administrator',
      adminEmail: actor.email || '',
      action: String(request.body?.action || 'ACTIVITY').slice(0, 64),
      description: String(request.body?.description || '').slice(0, 1000),
      timestamp: new Date().toISOString(),
      ipAddress: request.ip || 'unknown',
      location: String(request.body?.location || 'unknown').slice(0, 200),
    })
    response.status(201).json(log)
  } catch (error) { next(error) }
})

app.get('/api/payments', authenticate(REPORT_READ_ROLES), async (_request, response, next) => {
  try {
    const user = getAuthUser(response)
    const scope = studentScopeFilter(user)

    // Use $lookup to avoid loading all scoped student IDs into memory
    const scopeHasFilter = Object.keys(scope).length > 0
    const pipeline: Record<string, unknown>[] = [
      { $sort: { createdAt: -1 } },
      { $limit: 500 },
      {
        $lookup: {
          from: 'students',
          localField: 'studentId',
          foreignField: '_id',
          as: '_student',
          pipeline: [
            ...(scopeHasFilter ? [{ $match: scope }] : []),
            { $project: {
              name: 1,
              sdmId: 1,
              currency: 1,
              university: 1,
              universityName: 1,
              universityCode: 1,
              session: 1,
              enrollmentYearOfStudy: 1,
              currentYearOfStudy: 1,
              yearManualOverride: 1,
              yearOfStudy: 1,
              course: 1,
            } },
          ],
        },
      },
      ...(scopeHasFilter ? [{ $match: { '_student.0': { $exists: true } } }] : []),
      { $addFields: { studentId: { $ifNull: [{ $arrayElemAt: ['$_student', 0] }, null] } } },
      { $project: { _student: 0 } },
    ]
    const payments = await Payment.aggregate(pipeline).exec()
    response.json(payments)
  } catch (error) { next(error) }
})

app.get('/api/fee-update-logs', authenticate(REPORT_READ_ROLES), async (request, response, next) => {
  try {
    const user = getAuthUser(response)
    const scope = studentScopeFilter(user)
    const query: Record<string, unknown> = {}

    // Replace fan-out distinct() with a bounded scope query:
    // FeeUpdateLog.studentId is an ObjectId — we need to restrict to scoped students.
    // We cap the id list at 2000 to avoid unbounded $in; super-admins have no scope.
    if (Object.keys(scope).length > 0) {
      const ids = await Student.find(scope).select('_id').limit(2000).lean()
      query.studentId = { $in: ids.map((d) => d._id) }
    }

    const studentId = String(request.query.studentId || '').trim()
    if (studentId) {
      let targetId = studentId
      if (!mongoose.Types.ObjectId.isValid(studentId)) {
        const match = canonicalSdmId(studentId)
        const scopedQuery = Object.keys(scope).length > 0
          ? { $and: [scope, { $or: [{ sdmId: match }, { sdmId: studentId }] }] }
          : { $or: [{ sdmId: match }, { sdmId: studentId }] }
        const student = await Student.findOne(scopedQuery).select('_id').lean()
        if (!student) return response.json([])
        targetId = String(student._id)
      }
      query.studentId = new mongoose.Types.ObjectId(targetId)
    }

    const fromDate = String(request.query.fromDate || '').trim()
    const toDate = String(request.query.toDate || '').trim()
    if (fromDate || toDate) {
      const dateFilter: Record<string, Date> = {}
      if (fromDate) {
        const d = new Date(fromDate)
        if (Number.isNaN(d.getTime())) return response.status(400).json({ error: 'Invalid fromDate' })
        d.setHours(0, 0, 0, 0)
        dateFilter.$gte = d
      }
      if (toDate) {
        const d = new Date(toDate)
        if (Number.isNaN(d.getTime())) return response.status(400).json({ error: 'Invalid toDate' })
        d.setHours(23, 59, 59, 999)
        dateFilter.$lte = d
      }
      if (dateFilter.$gte && dateFilter.$lte && dateFilter.$gte > dateFilter.$lte) {
        return response.status(400).json({ error: 'fromDate must not be after toDate' })
      }
      query.createdAt = dateFilter
    }
    const logs = await FeeUpdateLog.find(query).sort({ createdAt: -1 }).limit(500).lean()
    response.json(logs)
  } catch (error) { next(error) }
})

const DEFAULT_SESSIONS = [
  { name: '2024-2030', startYear: 2024, endYear: 2030, status: 'active' },
  { name: '2023-2029', startYear: 2023, endYear: 2029, status: 'completed' },
  { name: '2025-2031', startYear: 2025, endYear: 2031, status: 'upcoming' },
  { name: '2022-2028', startYear: 2022, endYear: 2028, status: 'completed' },
  { name: '2026-2032', startYear: 2026, endYear: 2032, status: 'upcoming' },
]

app.get('/api/sessions', authenticate(['admin', 'super-admin', 'audit']), async (_request, response, next) => {
  try {
    let docs = await SessionBatch.find().sort({ startYear: -1 })
    if (docs.length === 0) {
      docs = await SessionBatch.insertMany(DEFAULT_SESSIONS)
    }
    response.json(docs.map((s) => ({
      id: s.name,
      name: s.name,
      startYear: s.startYear,
      endYear: s.endYear,
      status: s.status,
    })))
  } catch (error) { next(error) }
})

app.post('/api/sessions', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const { name, startYear, endYear, status } = request.body
    const created = await SessionBatch.create({ name, startYear, endYear, status: status || 'upcoming' })
    response.status(201).json({ id: created.name, name: created.name, startYear: created.startYear, endYear: created.endYear, status: created.status })
  } catch (error) { next(error) }
})

app.patch('/api/sessions/:id', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    // Allowlist fields to prevent arbitrary writes to SessionBatch documents
    const { name, startYear, endYear, status } = request.body as Record<string, unknown>
    const patch: Record<string, unknown> = {}
    if (name !== undefined) patch.name = String(name)
    if (startYear !== undefined) patch.startYear = Number(startYear)
    if (endYear !== undefined) patch.endYear = Number(endYear)
    if (status !== undefined) {
      const validStatuses = ['active', 'upcoming', 'completed']
      if (!validStatuses.includes(String(status))) {
        return response.status(400).json({ error: `status must be one of: ${validStatuses.join(', ')}` })
      }
      patch.status = String(status)
    }
    const updated = await SessionBatch.findOneAndUpdate(
      { name: request.params.id },
      { $set: patch },
      { new: true },
    )
    if (!updated) return response.status(404).json({ error: 'Session not found' })
    response.json({ id: updated.name, name: updated.name, startYear: updated.startYear, endYear: updated.endYear, status: updated.status })
  } catch (error) { next(error) }
})

app.delete('/api/sessions/:id', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const deleted = await SessionBatch.findOneAndDelete({ name: request.params.id })
    if (!deleted) return response.status(404).json({ error: 'Session not found' })
    response.json({ success: true })
  } catch (error) { next(error) }
})

app.get('/api/settings', authenticate(['admin', 'super-admin']), async (_request, response, next) => {
  try {
    let doc = await AppSettings.findOne({ key: 'global' })
    if (!doc) {
      doc = await AppSettings.create({ key: 'global', countries: [], branches: [] })
    }
    response.json(doc)
  } catch (error) { next(error) }
})

app.put('/api/settings', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const doc = await AppSettings.findOneAndUpdate(
      { key: 'global' },
      { countries: request.body.countries, branches: request.body.branches },
      { new: true, upsert: true },
    )
    response.json(doc)
  } catch (error) { next(error) }
})

app.get('/api/clearances', authenticate(['admin', 'super-admin']), async (_request, response, next) => {
  try {
    const user = getAuthUser(response)
    const scope = studentScopeFilter(user)
    const query: Record<string, unknown> = {}
    if (Object.keys(scope).length > 0) {
      // Cap at 2000 IDs to avoid unbounded $in; clearances are a small auxiliary collection
      const students = await Student.find(scope).select('_id sdmId').limit(2000).lean()
      query.$or = [
        { studentId: { $in: students.map((row) => row._id) } },
        { sdmId: { $in: students.map((row) => String(row.sdmId || '')).filter(Boolean) } },
      ]
    }
    response.json(await Clearance.find(query).sort({ createdAt: -1 }).limit(200).lean())
  } catch (error) { next(error) }
})

app.post('/api/clearances', authenticate(['admin', 'super-admin']), requirePermission('canProcessClearance'), async (request, response, next) => {
  try {
    const user = getAuthUser(response)
    const studentId = String(request.body?.studentId || '')
    if (studentId) {
      const doc = await findStudentDocument(Student, studentId)
      const access = authorizeStudentRecord(user, doc as Record<string, unknown> | null)
      if (!access.ok) return response.status(access.status).json({ error: access.error, code: access.code })
    }
    if (!studentId && user.role !== 'super-admin') {
      return response.status(400).json({ error: 'A clearance must be linked to a student', code: 'CLEARANCE_STUDENT_REQUIRED' })
    }
    // Allowlist fields to prevent mass assignment
    const { studentId: sid, studentName, sdmId, feeType, amount, currency, requestDate, status, exchangeRate, inrAmount, clearedDate, requestType, notes, requestedBy } = request.body || {}
    const created = await Clearance.create({ studentId: sid, studentName, sdmId, feeType, amount, currency, requestDate, status: status === 'approved' || status === 'rejected' ? 'pending' : (status || 'pending'), exchangeRate, inrAmount, clearedDate, requestType, notes, requestedBy })
    response.status(201).json(created)
  } catch (error) { next(error) }
})

app.patch('/api/clearances/:id', authenticate(['admin', 'super-admin']), requirePermission('canProcessClearance'), async (request, response, next) => {
  try {
    const current = await Clearance.findById(request.params.id).lean()
    if (!current) return response.status(404).json({ error: 'Clearance not found' })
    const actor = getAuthUser(response)
    if (actor.role !== 'super-admin') {
      const linkRef = current.studentId ? String(current.studentId) : String(current.sdmId || '')
      const linked = linkRef ? await findStudentDocument(Student, linkRef) : null
      const access = authorizeStudentRecord(actor, linked as Record<string, unknown> | null)
      if (!access.ok) return response.status(access.status).json({ error: access.error, code: access.code })
    }

    // Allowlist only fields that the approval workflow legitimately updates
    const { status, exchangeRate, inrAmount, clearedDate, processedBy, notes } = request.body || {}
    const validStatuses = ['pending', 'approved', 'rejected']
    if (status !== undefined && !validStatuses.includes(String(status))) {
      return response.status(400).json({ error: `status must be one of: ${validStatuses.join(', ')}` })
    }
    const patch: Record<string, unknown> = {}
    if (status !== undefined) patch.status = String(status)
    if (exchangeRate !== undefined) patch.exchangeRate = Number(exchangeRate)
    if (inrAmount !== undefined) patch.inrAmount = Number(inrAmount)
    if (clearedDate !== undefined) patch.clearedDate = String(clearedDate)
    if (processedBy !== undefined) patch.processedBy = String(processedBy)
    if (notes !== undefined) patch.notes = String(notes).slice(0, 1000)
    const updated = await Clearance.findByIdAndUpdate(request.params.id, { $set: patch }, { new: true })
    if (!updated) return response.status(404).json({ error: 'Clearance not found' })
    response.json(updated)
  } catch (error) { next(error) }
})

app.get('/api/edit-requests', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const user = getAuthUser(response)
    const inbox = String(request.query.inbox || '') === '1'
    const filter: Record<string, unknown> = {}
    if (request.query.status) filter.status = request.query.status
    if (request.query.studentId) filter.studentId = String(request.query.studentId)
    if (request.query.requestType) filter.requestType = normalizeEditRequestType(request.query.requestType)
    if (user.role !== 'super-admin') {
      filter.requestedById = user.id
    }
    if (inbox) {
      filter.status = user.role === 'super-admin' ? 'pending' : { $in: ['pending', 'approved'] }
    }
    const rows = await EditRequest.find(filter).sort({ createdAt: -1 }).limit(inbox ? 50 : 300).lean()
    response.json(rows.map((doc) => {
      const seenBy = Array.isArray(doc.seenByUserIds) ? doc.seenByUserIds.map(String) : []
      return { ...doc, seen: seenBy.includes(user.id) }
    }))
  } catch (error) { next(error) }
})

/** Mark inbox notifications as viewed for the current user. */
app.post('/api/edit-requests/seen', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const user = getAuthUser(response)
    const ids = Array.isArray(request.body?.ids)
      ? request.body.ids.map((id: unknown) => String(id || '').trim()).filter(Boolean)
      : []
    if (ids.length === 0) {
      return response.status(400).json({ error: 'ids array is required' })
    }
    const filter: Record<string, unknown> = { _id: { $in: ids } }
    if (user.role !== 'super-admin') {
      filter.requestedById = user.id
    }
    const result = await EditRequest.updateMany(filter, { $addToSet: { seenByUserIds: user.id } })
    response.json({ ok: true, matched: result.matchedCount, modified: result.modifiedCount })
  } catch (error) { next(error) }
})

app.post('/api/edit-requests', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const user = response.locals.user as { id: string; role: string }
    const { studentId, studentName, sdmId, notes } = request.body || {}
    const requestType = normalizeEditRequestType(request.body?.requestType)
    if (!studentId || !studentName) {
      return response.status(400).json({ error: 'studentId and studentName are required' })
    }
    if (requestType === FEE_TOTALS_REQUEST && String(notes || '').trim().length < 8) {
      return response.status(400).json({ error: 'A reason (at least 8 characters) is required to change locked fee totals' })
    }
    const doc = await findStudentDocument(Student, String(studentId))
    const access = authorizeStudentRecord(getAuthUser(response), doc as Record<string, unknown> | null)
    if (!access.ok) return response.status(access.status).json({ error: access.error, code: access.code })

    const existing = await EditRequest.findOne(pendingRequestQuery(
      String(studentId),
      requestType,
      user.id,
      String(sdmId || ''),
    ))
    if (existing) {
      return response.status(409).json({
        error: requestType === FEE_TOTALS_REQUEST
          ? 'You already have a pending fee-totals change request for this student'
          : 'You already have a pending edit request for this student',
        request: existing,
      })
    }

    const requester = await User.findById(user.id).select('name email').lean()
    const created = await EditRequest.create({
      studentId: String(studentId),
      studentName: String(studentName),
      sdmId: String(sdmId || ''),
      requestType,
      notes: notes ? String(notes) : undefined,
      requestedById: user.id,
      requestedByName: requester?.name || 'Administrator',
      requestedByEmail: requester?.email || '',
      requestDate: new Date().toISOString(),
      status: 'pending',
    })

    await ActivityLog.create({
      id: `act-${Date.now()}`,
      adminName: requester?.name || 'Administrator',
      adminEmail: requester?.email || '',
      action: requestType === FEE_TOTALS_REQUEST ? 'REQUEST_FEE_TOTALS_EDIT' : 'REQUEST_EDIT',
      description: requestType === FEE_TOTALS_REQUEST
        ? `Requested fee totals change for ${studentName} (${sdmId || studentId}): ${String(notes).trim()}`
        : `Requested edit access for ${studentName} (${sdmId || studentId})`,
      timestamp: new Date().toISOString(),
    })

    response.status(201).json(created)
  } catch (error) { next(error) }
})

app.patch('/api/edit-requests/:id', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const user = response.locals.user as { id: string; role: string }
    const status = String(request.body?.status || '')
    if (!['approved', 'rejected', 'used'].includes(status)) {
      return response.status(400).json({ error: 'status must be approved, rejected, or used' })
    }

    if (user.role !== 'super-admin' && status !== 'used') {
      return response.status(403).json({ error: 'Only super admin can approve or reject edit requests' })
    }

    const processor = await User.findById(user.id).select('name email').lean()
    const existing = await EditRequest.findById(request.params.id)
    if (!existing) return response.status(404).json({ error: 'Edit request not found' })

    // The server consumes approvals when an edit is accepted, so a client confirming "used" afterwards is a no-op.
    if (status === 'used' && user.role !== 'super-admin' && existing.status === 'used' && existing.requestedById === user.id) {
      return response.json(existing)
    }
    if (status === 'used' && user.role !== 'super-admin') {
      if (existing.status !== 'approved') {
        return response.status(400).json({ error: 'Only approved requests can be marked used' })
      }
      if (existing.requestedById !== user.id) {
        return response.status(403).json({ error: 'You can only consume your own edit approval' })
      }
    }

    const patch: Record<string, unknown> = {
      status,
      processedAt: status === 'used' ? existing.processedAt : new Date().toISOString(),
      processedBy: status === 'used'
        ? existing.processedBy
        : (processor?.name || processor?.email || 'Super Admin'),
      notes: request.body?.notes ?? existing.notes,
    }
    // New status = fresh inbox notification for the requester (and clears reviewer seen).
    if (status === 'approved' || status === 'rejected') {
      patch.seenByUserIds = []
    }

    const updated = await EditRequest.findByIdAndUpdate(
      request.params.id,
      { $set: patch },
      { new: true },
    )

    if (status === 'approved' || status === 'rejected') {
      await ActivityLog.create({
        id: `act-${Date.now()}`,
        adminName: processor?.name || 'Super Admin',
        adminEmail: processor?.email || '',
        action: status === 'approved' ? 'APPROVE_EDIT' : 'REJECT_EDIT',
        description: `${status === 'approved' ? 'Approved' : 'Rejected'} edit request for ${updated!.studentName} (${updated!.sdmId || updated!.studentId})`,
        timestamp: new Date().toISOString(),
      })
    }

    response.json(updated)
  } catch (error) { next(error) }
})

app.post('/api/payments/:id/send-link', authenticate(['admin', 'super-admin']), async (request, response, next) => {
  try {
    const payment = await Payment.findById(request.params.id).populate('studentId')
    if (!payment) return response.status(404).json({ error: 'Payment not found' })
    const student = payment.studentId as unknown as { email?: string; name?: string; universityCode?: string } | null
    if (!student) return response.status(404).json({ error: 'Student for this payment no longer exists', code: 'STUDENT_NOT_FOUND' })
    const access = authorizeStudentRecord(getAuthUser(response), student as unknown as Record<string, unknown>)
    if (!access.ok) return response.status(access.status).json({ error: access.error, code: access.code })
    if (!student.email || !student.email.includes('@')) {
      return response.status(422).json({ error: 'This student has no email address on file', code: 'STUDENT_EMAIL_MISSING' })
    }
    if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS || !env.SMTP_FROM) {
      return response.status(503).json({ error: 'SMTP is not configured' })
    }
    const token = crypto.randomBytes(32).toString('hex')
    payment.paymentLinkToken = token
    payment.paymentLinkExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    payment.paymentLinkSentAt = new Date()
    await payment.save()
    // The web app has no /pay/:token page yet; the link is kept on one valid origin so it is at least well-formed.
    const link = `${appPublicOrigin()}/pay/${token}`
    await nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    }).sendMail({
      from: env.SMTP_FROM,
      to: student.email,
      subject: 'FeeFlow payment link',
      text: `Hello ${student.name}, pay your fee securely: ${link}`,
    })
    response.json({ paymentLink: link })
  } catch (error) { next(error) }
})

if (!isVercel && process.env.NODE_ENV === 'production') {
  const distPath = path.resolve('dist')
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath))
    app.get(/^(?!\/api).*/, (_request, response) => {
      response.sendFile(path.join(distPath, 'index.html'))
    })
  }
}

app.use(errorHandler)

export default app
