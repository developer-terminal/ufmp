import fs from 'node:fs'
import type { Response } from 'express'
import mongoose from 'mongoose'
import { authorizeStudentRecord } from './authAuthorize.js'
import type { AuthUser } from './authPermissions.js'
import { findStudentDocument } from './feeUpdate.js'
import { resolveFileReference, type ResolvedFile } from './fileStorage.js'
import { Student } from './models.js'
import { sanitizeOriginalFilename } from './uploadSecurity.js'

export async function authorizeResolvedFile(user: AuthUser, resolved: ResolvedFile) {
  const studentId = resolved.kind === 'record'
    ? String(resolved.record.studentId || '')
    : resolved.studentId

  if (!studentId) {
    if (user.role === 'super-admin') return { ok: true as const }
    return {
      ok: false as const,
      status: 403 as const,
      error: 'File is not linked to a student',
      code: 'FORBIDDEN',
    }
  }

  const student = await findStudentDocument(Student, studentId)
  return authorizeStudentRecord(user, student as Record<string, unknown> | null)
}

export async function streamAuthorizedFile(user: AuthUser, fileId: string, response: Response) {
  if (fileId.includes('/') || fileId.includes('..') || fileId.includes('\0')) {
    return response.status(400).json({ error: 'Invalid file id', code: 'INVALID_FILE_ID' })
  }

  const resolved = await resolveFileReference(fileId)
  if (!resolved) {
    return response.status(404).json({ error: 'File not found', code: 'FILE_NOT_FOUND' })
  }

  const access = await authorizeResolvedFile(user, resolved)
  if (!access.ok) {
    return response.status(access.status).json({ error: access.error, code: access.code })
  }

  const originalName = resolved.kind === 'record'
    ? resolved.record.originalName
    : resolved.originalName
  const mimeType = resolved.kind === 'record'
    ? resolved.record.mimeType
    : resolved.mimeType

  response.setHeader('Content-Type', mimeType)
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Content-Security-Policy', "default-src 'none'")
  response.setHeader(
    'Content-Disposition',
    `inline; filename="${sanitizeOriginalFilename(originalName).replace(/"/g, '')}"`,
  )

  const stream = fs.createReadStream(resolved.absolutePath)
  stream.on('error', () => {
    if (!response.headersSent) {
      response.status(404).json({ error: 'File not found', code: 'FILE_NOT_FOUND' })
    }
  })
  stream.pipe(response)
}

export function paymentProofToDownloadItem(payment: {
  _id?: unknown
  receiptNo?: string
  proof?: { fileName?: string; filePath?: string; fileId?: string; mimeType?: string }
}) {
  const fileId = payment.proof?.fileId
    || (payment.proof?.filePath ? extractLegacyFileId(payment.proof.filePath) : '')
  if (!fileId && !payment.proof?.fileName) return null
  return {
    paymentId: String(payment._id || ''),
    receiptNo: payment.receiptNo || '',
    fileName: payment.proof?.fileName || '',
    fileId: fileId || '',
    downloadUrl: fileId ? `/api/files/${fileId}` : '',
    mimeType: payment.proof?.mimeType || '',
  }
}

export function extractLegacyFileId(filePath: string): string {
  const base = String(filePath || '').split(/[/\\]/).pop() || ''
  return mongoose.Types.ObjectId.isValid(base) ? base : base
}
