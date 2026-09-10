import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { Express } from 'express'
import multer from 'multer'
import mongoose from 'mongoose'
import { StoredFile, Student, Payment } from './models.js'
import { uploadConfig, ensureUploadDirs } from './uploadConfig.js'
import {
  assertAllowedUpload,
  isSafeStorageBasename,
  resolvePathWithinRoot,
  sanitizeOriginalFilename,
  UploadRejectedError,
} from './uploadSecurity.js'

try {
  ensureUploadDirs()
} catch (err) {
  console.warn('[fileStorage] upload directories not created at startup:', err)
}

export type StoredFileRecord = {
  _id: mongoose.Types.ObjectId
  storageName: string
  originalName: string
  mimeType: string
  size: number
  studentId?: mongoose.Types.ObjectId
  uploadedBy?: mongoose.Types.ObjectId
  category: 'receipt' | 'payment_proof' | 'document'
}

export type ResolvedFile =
  | { kind: 'record'; record: StoredFileRecord; absolutePath: string }
  | { kind: 'legacy'; storageName: string; studentId: string; absolutePath: string; mimeType: string; originalName: string }

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: uploadConfig.maxBytes },
})

export function uploadSingle(fieldName: string) {
  return memoryUpload.single(fieldName)
}

export function publicFileUrl(fileId: string) {
  return `/api/files/${fileId}`
}

export function normalizeReceiptUrl(raw: unknown, fileId?: unknown): string {
  const id = String(fileId || '').trim()
  if (id && mongoose.Types.ObjectId.isValid(id)) return publicFileUrl(id)
  const url = String(raw || '').trim()
  if (url.startsWith('/api/files/')) return url
  if (url.startsWith('/uploads/')) {
    const base = path.basename(url)
    if (isSafeStorageBasename(base)) return publicFileUrl(base)
  }
  return url
}

export async function persistUploadedFile(options: {
  buffer: Buffer
  originalName: string
  declaredMime: string
  studentId?: string
  uploadedBy?: string
  category: StoredFileRecord['category']
}): Promise<StoredFileRecord> {
  const detected = assertAllowedUpload(options.buffer, options.originalName, options.declaredMime)
  const storageName = `${crypto.randomUUID()}${detected.ext}`
  const absolutePath = path.join(uploadConfig.dir, storageName)
  await fs.promises.writeFile(absolutePath, options.buffer)

  const doc = await StoredFile.create({
    storageName,
    originalName: sanitizeOriginalFilename(options.originalName),
    mimeType: detected.mime,
    size: options.buffer.length,
    studentId: options.studentId && mongoose.Types.ObjectId.isValid(options.studentId)
      ? new mongoose.Types.ObjectId(options.studentId)
      : undefined,
    uploadedBy: options.uploadedBy && mongoose.Types.ObjectId.isValid(options.uploadedBy)
      ? new mongoose.Types.ObjectId(options.uploadedBy)
      : undefined,
    category: options.category,
  })

  return doc.toObject() as StoredFileRecord
}

function absolutePathForStorageName(storageName: string): string | null {
  const primary = resolvePathWithinRoot(uploadConfig.dir, storageName)
  if (primary && fs.existsSync(primary)) return primary
  const legacy = resolvePathWithinRoot(uploadConfig.legacyDir, storageName)
  if (legacy && fs.existsSync(legacy)) return legacy
  return null
}

async function findStudentIdForLegacyStorage(storageName: string): Promise<string | null> {
  const rx = new RegExp(`${storageName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)
  const payment = await Payment.findOne({ 'proof.filePath': rx }).select('studentId').lean()
  if (payment?.studentId) return String(payment.studentId)

  const students = await Student.find({
    $or: [
      { 'installments.receiptUrl': { $regex: storageName } },
      { 'paymentHistory.receiptUrl': { $regex: storageName } },
    ],
  }).select('_id').limit(2).lean()

  if (students.length === 1) return String(students[0]._id)
  return students[0] ? String(students[0]._id) : null
}

export async function resolveFileReference(id: string): Promise<ResolvedFile | null> {
  const key = String(id || '').trim()
  if (!key) return null

  if (mongoose.Types.ObjectId.isValid(key) && key.length === 24) {
    const record = await StoredFile.findById(key).lean()
    if (record) {
      const absolutePath = absolutePathForStorageName(record.storageName)
      if (!absolutePath) return null
      return { kind: 'record', record: record as StoredFileRecord, absolutePath }
    }
  }

  if (!isSafeStorageBasename(key)) return null

  const byName = await StoredFile.findOne({ storageName: key }).lean()
  if (byName) {
    const absolutePath = absolutePathForStorageName(byName.storageName)
    if (!absolutePath) return null
    return { kind: 'record', record: byName as StoredFileRecord, absolutePath }
  }

  const absolutePath = absolutePathForStorageName(key)
  if (!absolutePath) return null
  const studentId = await findStudentIdForLegacyStorage(key)
  if (!studentId) return null

  return {
    kind: 'legacy',
    storageName: key,
    studentId,
    absolutePath,
    mimeType: guessLegacyMime(key),
    originalName: key,
  }
}

function guessLegacyMime(storageName: string): string {
  const ext = path.extname(storageName).toLowerCase()
  if (ext === '.pdf') return 'application/pdf'
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.png') return 'image/png'
  if (ext === '.webp') return 'image/webp'
  if (ext === '.doc') return 'application/msword'
  if (ext === '.docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  return 'application/octet-stream'
}

export function handleUploadError(error: unknown, response: Express.Response, next: Express.NextFunction) {
  if (error instanceof UploadRejectedError) {
    return response.status(error.status).json({ error: error.message, code: error.code })
  }
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return response.status(413).json({
        error: `File exceeds maximum upload size of ${uploadConfig.maxBytes} bytes`,
        code: 'UPLOAD_TOO_LARGE',
      })
    }
    return response.status(400).json({ error: error.message, code: 'UPLOAD_FAILED' })
  }
  return next(error)
}
