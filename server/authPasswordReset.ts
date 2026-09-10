import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import nodemailer from 'nodemailer'
import { env } from './env.js'
import { User, Student } from './models.js'
import { isSmtpConfigured } from './notify.js'
import { isEmailIdentifier, sdmLookupFilter } from './sdmId.js'

const RESET_TTL_MS = 60 * 60 * 1000
const GENERIC_OK = 'If an account exists and email is configured, reset instructions will be sent.'

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

async function findUserForReset(identifierRaw: string) {
  const identifier = identifierRaw.trim()
  if (isEmailIdentifier(identifier)) {
    return User.findOne({ email: identifier.toLowerCase() }).select('+passwordResetTokenHash +passwordResetExpires')
  }
  const filter = sdmLookupFilter(identifier)
  if (!filter) return null
  const student = await Student.findOne(filter).select('_id email').lean()
  if (!student) return null
  return User.findOne({ studentId: student._id }).select('+passwordResetTokenHash +passwordResetExpires')
}

async function sendResetEmail(to: string, token: string) {
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  })
  const origin = env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:5173'
  const link = `${origin}/reset-password?token=${encodeURIComponent(token)}`
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: 'UFMP password reset',
    text: `A password reset was requested for your account.\n\nOpen this link within 1 hour:\n${link}\n\nIf you did not request this, ignore this email.`,
  })
}

export async function requestPasswordReset(identifier: string) {
  const configured = isSmtpConfigured()
  const user = await findUserForReset(identifier)
  if (configured && user?.email && user.email.includes('@') && !user.email.endsWith('@students.ufm.local')) {
    const token = crypto.randomBytes(32).toString('hex')
    user.passwordResetTokenHash = hashToken(token)
    user.passwordResetExpires = new Date(Date.now() + RESET_TTL_MS)
    await user.save()
    try {
      await sendResetEmail(user.email, token)
    } catch (err) {
      console.warn('[auth] password reset email failed:', err instanceof Error ? err.message : err)
    }
  } else if (!configured) {
    console.warn('[auth] password reset requested but SMTP is not configured (SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM).')
  }
  return { ok: true, message: GENERIC_OK, emailConfigured: configured }
}

export async function resetPasswordWithToken(tokenRaw: string, newPassword: string) {
  const tokenHash = hashToken(String(tokenRaw || '').trim())
  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpires: { $gt: new Date() },
  }).select('+passwordResetTokenHash +passwordResetExpires +passwordHash tokenVersion')

  if (!user) {
    throw Object.assign(new Error('Reset link is invalid or has expired'), { status: 400, code: 'RESET_INVALID' })
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12)
  user.mustChangePassword = false
  user.passwordResetTokenHash = undefined
  user.passwordResetExpires = undefined
  user.tokenVersion = Number(user.tokenVersion || 0) + 1
  await user.save()
  return { ok: true }
}
