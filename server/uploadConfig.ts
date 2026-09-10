import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const isVercel = !!process.env.VERCEL

const DEFAULT_MAX = 10 * 1024 * 1024

export const uploadConfig = {
  /** Private storage — never served as static assets */
  dir: process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : isVercel
      ? path.join(os.tmpdir(), 'ufm-private-uploads')
      : path.resolve('storage/private-uploads'),
  /** Previous public uploads folder — read-only fallback for existing files */
  legacyDir: process.env.UPLOAD_LEGACY_DIR
    ? path.resolve(process.env.UPLOAD_LEGACY_DIR)
    : path.resolve('uploads'),
  maxBytes: Math.max(
    1024,
    Number(process.env.UPLOAD_MAX_BYTES) || DEFAULT_MAX,
  ),
}

export function ensureUploadDirs() {
  for (const dir of [uploadConfig.dir, uploadConfig.legacyDir]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
  }
}
