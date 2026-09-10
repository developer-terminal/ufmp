import type { NextFunction, Request, Response } from 'express'
import multer from 'multer'
import { ZodError } from 'zod'
import { UploadRejectedError } from './uploadSecurity.js'
import { uploadConfig } from './uploadConfig.js'

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public code?: string,
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res, next).catch(next)
  }
}

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({ error: error.message, code: error.code })
  }

  if (error instanceof UploadRejectedError) {
    return res.status(error.status).json({ error: error.message, code: error.code })
  }

  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: `File exceeds maximum upload size of ${uploadConfig.maxBytes} bytes`,
        code: 'UPLOAD_TOO_LARGE',
      })
    }
    return res.status(400).json({ error: error.message, code: 'UPLOAD_FAILED' })
  }

  if (error instanceof ZodError) {
    const firstIssue = error.issues[0]
    const detail = firstIssue ? `${firstIssue.path.join('.')}: ${firstIssue.message}` : 'Invalid request body'
    return res.status(422).json({ error: `Validation failed — ${detail}`, code: 'VALIDATION_ERROR' })
  }

  if (error && typeof error === 'object' && 'name' in error && error.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid ID format', code: 'INVALID_ID' })
  }

  if (error && typeof error === 'object' && 'code' in error && (error as { code: number }).code === 11000) {
    return res.status(409).json({ error: 'Duplicate record already exists', code: 'DUPLICATE_KEY' })
  }

  const message = error instanceof Error ? error.message : 'Internal server error'
  console.error('[api] unhandled error:', message, error)
  const isProduction = process.env.NODE_ENV === 'production'
  return res.status(500).json({
    error: isProduction ? 'Internal server error' : message,
    code: 'INTERNAL_ERROR',
  })
}
