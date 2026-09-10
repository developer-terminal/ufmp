import path from 'node:path'

export const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
])

const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.com', '.msi', '.scr', '.ps1', '.vbs', '.js', '.mjs', '.cjs',
  '.html', '.htm', '.svg', '.xml', '.zip', '.rar', '.7z', '.tar', '.gz', '.sh', '.php',
])

type DetectedType = {
  mime: string
  ext: string
}

function hasPrefix(buffer: Buffer, prefix: number[]) {
  if (buffer.length < prefix.length) return false
  return prefix.every((byte, index) => buffer[index] === byte)
}

/** Sniff file type from magic bytes — do not trust client extension/MIME alone. */
export function detectFileType(buffer: Buffer): DetectedType | null {
  if (buffer.length < 4) return null

  if (hasPrefix(buffer, [0x25, 0x50, 0x44, 0x46])) {
    return { mime: 'application/pdf', ext: '.pdf' }
  }
  if (hasPrefix(buffer, [0xff, 0xd8, 0xff])) {
    return { mime: 'image/jpeg', ext: '.jpg' }
  }
  if (hasPrefix(buffer, [0x89, 0x50, 0x4e, 0x47])) {
    return { mime: 'image/png', ext: '.png' }
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return { mime: 'image/webp', ext: '.webp' }
  }
  if (hasPrefix(buffer, [0xd0, 0xcf, 0x11, 0xe0])) {
    return { mime: 'application/msword', ext: '.doc' }
  }
  if (hasPrefix(buffer, [0x50, 0x4b, 0x03, 0x04])) {
    // ZIP container — allow only Word Open XML (docx), not generic archives
    const sample = buffer.toString('latin1')
    if (sample.includes('word/')) {
      return {
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ext: '.docx',
      }
    }
    return null
  }

  return null
}

export function isSafeStorageBasename(name: string): boolean {
  if (!name || name.length > 128) return false
  if (name.includes('/') || name.includes('\\') || name.includes('..')) return false
  if (name.includes('\0')) return false
  return /^[a-zA-Z0-9._-]+$/.test(name)
}

export function sanitizeOriginalFilename(raw: string): string {
  const base = path.basename(String(raw || 'file')).replace(/[\0\r\n]/g, '')
  const cleaned = base.replace(/[^a-zA-Z0-9._ -]/g, '_').trim()
  return cleaned.slice(0, 180) || 'file'
}

export function isBlockedExtension(filename: string): boolean {
  const ext = path.extname(filename).toLowerCase()
  return BLOCKED_EXTENSIONS.has(ext)
}

export function assertAllowedUpload(buffer: Buffer, originalName: string, declaredMime: string): DetectedType {
  if (isBlockedExtension(originalName)) {
    throw new UploadRejectedError('File type is not allowed', 'UPLOAD_TYPE_FORBIDDEN')
  }

  const detected = detectFileType(buffer)
  if (!detected) {
    throw new UploadRejectedError('Could not verify file type', 'UPLOAD_TYPE_UNKNOWN')
  }

  if (!ALLOWED_UPLOAD_MIMES.has(detected.mime)) {
    throw new UploadRejectedError('File type is not allowed', 'UPLOAD_TYPE_FORBIDDEN')
  }

  const declared = String(declaredMime || '').split(';')[0].trim().toLowerCase()
  if (declared && declared !== detected.mime && !(declared === 'image/jpg' && detected.mime === 'image/jpeg')) {
    throw new UploadRejectedError('Declared file type does not match file contents', 'UPLOAD_MIME_MISMATCH')
  }

  return detected
}

export class UploadRejectedError extends Error {
  code: string
  status: number

  constructor(message: string, code: string, status = 400) {
    super(message)
    this.code = code
    this.status = status
  }
}

export function resolvePathWithinRoot(rootDir: string, storageName: string): string | null {
  if (!isSafeStorageBasename(storageName)) return null
  const resolved = path.resolve(rootDir, storageName)
  const root = path.resolve(rootDir)
  if (!resolved.startsWith(root + path.sep) && resolved !== root) return null
  return resolved
}
