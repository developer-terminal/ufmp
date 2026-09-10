import nodemailer from 'nodemailer'
import { env } from './env.js'
import { formatStudyYearLabel, getEffectiveYearOfStudy } from './academicYear.js'
import { calculateFees, normalizeCurrency } from './feeCalc.js'
import { mapDbStudentToFrontend } from './studentMapper.js'

export type NotifyChannel = 'email' | 'sms' | 'whatsapp'

export interface NotifyStudentInput {
  id: string
  name: string
  email?: string
  phone?: string
  sdmId?: string
  session?: string
  currency?: string
  pendingFee: number
  yearLabel: string
  guardianPhone?: string
}

export function isSmtpConfigured(): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.SMTP_FROM)
}

export function isWhatsAppConfigured(): boolean {
  return Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID)
}

export function isSmsConfigured(): boolean {
  return Boolean(env.SMS_PROVIDER && env.SMS_API_KEY)
}

export function getChannelStatus() {
  return {
    email: { configured: isSmtpConfigured() },
    sms: { configured: isSmsConfigured(), provider: env.SMS_PROVIDER || null },
    whatsapp: {
      configured: isWhatsAppConfigured(),
      templateName: env.WHATSAPP_TEMPLATE_NAME || null,
    },
  }
}

export function buildPendingFeeEmail(student: NotifyStudentInput, note?: string) {
  const currency = normalizeCurrency(student.currency)
  const pending = Number(student.pendingFee) || 0
  const amount =
    currency === 'INR'
      ? `₹${pending.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
      : `$${pending.toLocaleString('en-US', { maximumFractionDigits: 0 })}`

  const subject = `Fee reminder: ${amount} pending — ${student.yearLabel}`
  const text = [
    `Dear ${student.name},`,
    '',
    `This is a reminder regarding your university fee dues.`,
    '',
    `SDM ID: ${String(student.sdmId || '').replace(/^rus-sdm-/i, '') || '—'}`,
    `Year of Study: ${student.yearLabel}`,
    `Session: ${student.session || '—'}`,
    `Pending Fee: ${amount}`,
    '',
    note ? `Note from admin: ${note}` : '',
    note ? '' : '',
    'Please clear the pending amount at the earliest.',
    '',
    'Regards,',
    'University Fee Management Portal (UFMP)',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n')

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#0f172a">
      <p>Dear <strong>${escapeHtml(student.name)}</strong>,</p>
      <p>This is a reminder regarding your university fee dues.</p>
      <table style="border-collapse:collapse;margin:16px 0">
        <tr><td style="padding:4px 12px 4px 0;color:#64748b">SDM ID</td><td style="padding:4px 0;font-weight:600">${escapeHtml(String(student.sdmId || '').replace(/^rus-sdm-/i, '') || '—')}</td></tr>
        <tr><td style="padding:4px 12px 4px 0;color:#64748b">Year of Study</td><td style="padding:4px 0;font-weight:600">${escapeHtml(student.yearLabel)}</td></tr>
        <tr><td style="padding:4px 12px 4px 0;color:#64748b">Session</td><td style="padding:4px 0;font-weight:600">${escapeHtml(student.session || '—')}</td></tr>
        <tr><td style="padding:4px 12px 4px 0;color:#64748b">Pending Fee</td><td style="padding:4px 0;font-weight:700;color:#b45309">${escapeHtml(amount)}</td></tr>
      </table>
      ${note ? `<p><strong>Note from admin:</strong> ${escapeHtml(note)}</p>` : ''}
      <p>Please clear the pending amount at the earliest.</p>
      <p>Regards,<br/>University Fee Management Portal (UFMP)</p>
    </div>
  `

  return { subject, text, html }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function toNotifyStudent(doc: Record<string, any>): NotifyStudentInput {
  const mapped = mapDbStudentToFrontend(doc)
  const fees = calculateFees(mapped.totalFee, mapped.paidFee)
  const year = getEffectiveYearOfStudy({
    session: mapped.session,
    enrollmentYearOfStudy: mapped.enrollmentYearOfStudy,
    currentYearOfStudy: mapped.currentYearOfStudy,
    yearManualOverride: mapped.yearManualOverride,
  })

  return {
    id: mapped.id,
    name: mapped.name,
    email: mapped.email,
    phone: mapped.phone,
    sdmId: mapped.sdmId,
    session: mapped.session,
    currency: mapped.currency,
    pendingFee: fees.pending,
    yearLabel: formatStudyYearLabel(year),
    guardianPhone: mapped.guardianPhone,
  }
}

export async function sendPendingFeeEmails(
  students: NotifyStudentInput[],
  note?: string,
): Promise<Array<{ id: string; email: string; status: 'sent' | 'skipped' | 'failed'; error?: string }>> {
  if (!isSmtpConfigured()) {
    return students.map((s) => ({
      id: s.id,
      email: s.email || '',
      status: 'failed' as const,
      error: 'SMTP is not configured',
    }))
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  })

  const results: Array<{ id: string; email: string; status: 'sent' | 'skipped' | 'failed'; error?: string }> = []

  for (const student of students) {
    const email = String(student.email || '').trim()
    if (!email || !email.includes('@')) {
      results.push({ id: student.id, email, status: 'skipped', error: 'No valid email' })
      continue
    }
    if (Number(student.pendingFee) <= 0) {
      results.push({ id: student.id, email, status: 'skipped', error: 'No pending fee' })
      continue
    }

    try {
      const mail = buildPendingFeeEmail(student, note)
      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      })
      results.push({ id: student.id, email, status: 'sent' })
    } catch (err: any) {
      results.push({
        id: student.id,
        email,
        status: 'failed',
        error: err?.message || 'Send failed',
      })
    }
  }

  return results
}

export type WhatsAppSendResult = {
  id: string
  phone: string
  status: 'sent' | 'skipped' | 'failed'
  error?: string
}

/** Prefer student phone, then guardian / contact. */
export function resolveNotifyPhone(student: NotifyStudentInput): string {
  return String(student.phone || student.guardianPhone || '').trim()
}

/**
 * WhatsApp Cloud API expects digits in international format without '+'.
 * 10-digit Indian mobiles are prefixed with 91.
 */
export function normalizeWhatsAppPhone(raw: string): string | null {
  const digits = String(raw || '').replace(/\D/g, '')
  if (!digits) return null
  if (digits.length === 10) return `91${digits}`
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`
  if (digits.length === 12 && digits.startsWith('91')) return digits
  if (digits.length >= 11 && digits.length <= 15) return digits
  return null
}

export async function sendPendingFeeWhatsApp(
  students: NotifyStudentInput[],
  note?: string,
): Promise<WhatsAppSendResult[]> {
  if (!isWhatsAppConfigured()) {
    return students.map((s) => ({
      id: s.id,
      phone: resolveNotifyPhone(s),
      status: 'skipped' as const,
      error: 'WhatsApp is not configured (set WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID)',
    }))
  }

  const version = env.WHATSAPP_API_VERSION || 'v21.0'
  const endpoint = `https://graph.facebook.com/${version}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`
  const results: WhatsAppSendResult[] = []

  for (const student of students) {
    const rawPhone = resolveNotifyPhone(student)
    const phone = normalizeWhatsAppPhone(rawPhone)
    if (!phone) {
      results.push({ id: student.id, phone: rawPhone, status: 'skipped', error: 'No valid phone number' })
      continue
    }
    if (Number(student.pendingFee) <= 0) {
      results.push({ id: student.id, phone, status: 'skipped', error: 'No pending fee' })
      continue
    }

    try {
      const templateName = env.WHATSAPP_TEMPLATE_NAME
      const templateLang = env.WHATSAPP_TEMPLATE_LANG || 'en'
      const currency = normalizeCurrency(student.currency)
      const amount = Number(student.pendingFee) || 0
      const amountStr = currency === 'INR'
        ? `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
        : `$${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`

      let body: Record<string, unknown>
      if (templateName) {
        body = {
          messaging_product: 'whatsapp',
          to: phone,
          type: 'template',
          template: {
            name: templateName,
            language: { code: templateLang },
            components: [{
              type: 'body',
              parameters: [
                { type: 'text', text: student.name },
                { type: 'text', text: amountStr },
                { type: 'text', text: student.yearLabel },
                { type: 'text', text: student.session || '—' },
              ],
            }],
          },
        }
      } else {
        const mail = buildPendingFeeEmail(student, note)
        body = {
          messaging_product: 'whatsapp',
          to: phone,
          type: 'text',
          text: { preview_url: false, body: mail.text },
        }
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })
      if (!response.ok) {
        const detail = await response.text().catch(() => '')
        results.push({
          id: student.id,
          phone,
          status: 'failed',
          error: detail.slice(0, 240) || `WhatsApp API ${response.status}`,
        })
        continue
      }
      results.push({ id: student.id, phone, status: 'sent' })
    } catch (err: any) {
      results.push({
        id: student.id,
        phone,
        status: 'failed',
        error: err?.message || 'WhatsApp send failed',
      })
    }
  }

  return results
}
