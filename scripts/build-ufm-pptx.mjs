import fs from 'node:fs'
import path from 'node:path'
import PptxGenJS from 'pptxgenjs'

const SHOT = path.resolve('docs/gamma-ppt/screenshots')
const OUT_DIR = path.resolve('docs/gamma-ppt')
const OUT = path.join(OUT_DIR, 'UFM-University-Fee-Management.pptx')

const C = {
  navy: '0F172A',
  indigo: '4F46E5',
  indigoSoft: 'EEF2FF',
  slate: '475569',
  muted: '64748B',
  line: 'E2E8F0',
  white: 'FFFFFF',
  bg: 'F8FAFC',
  green: '047857',
  amber: 'B45309',
  red: 'B91C1C',
}

function exists(name) {
  return fs.existsSync(path.join(SHOT, name))
}

function img(name) {
  return path.join(SHOT, name)
}

function chrome(slide, title, kicker = 'UFM  ·  University Fee Management') {
  slide.addShape('rect', { x: 0, y: 0, w: 13.333, h: 0.72, fill: { color: C.navy } })
  slide.addText(kicker, {
    x: 0.4, y: 0.08, w: 8, h: 0.22,
    fontFace: 'Calibri', fontSize: 10, color: 'A5B4FC', margin: 0,
  })
  slide.addText(title, {
    x: 0.4, y: 0.28, w: 12.5, h: 0.36,
    fontFace: 'Calibri', fontSize: 20, bold: true, color: C.white, margin: 0,
  })
  slide.addShape('rect', { x: 0, y: 7.28, w: 13.333, h: 0.22, fill: { color: C.navy } })
  slide.addText('Confidential  ·  Internal product briefing  ·  2026', {
    x: 0.4, y: 7.28, w: 12.5, h: 0.22,
    fontFace: 'Calibri', fontSize: 9, color: 'CBD5E1', margin: 0, valign: 'middle',
  })
}

function bullets(slide, items, box) {
  slide.addText(
    items.map((t) => ({ text: t, options: { bullet: true, breakLine: true } })),
    {
      x: box.x, y: box.y, w: box.w, h: box.h,
      fontFace: 'Calibri', fontSize: box.size || 13, color: C.slate, valign: 'top', paraSpacing: 6,
    },
  )
}

function pill(slide, text, x, y, w, color = C.indigo) {
  slide.addShape('roundRect', {
    x, y, w, h: 0.28, fill: { color: C.indigoSoft }, rectRadius: 0.08,
  })
  slide.addText(text, {
    x, y, w, h: 0.28,
    fontFace: 'Calibri', fontSize: 10, color, align: 'center', valign: 'middle', bold: true, margin: 0,
  })
}

const pptx = new PptxGenJS()
pptx.defineLayout({ name: 'WIDE', width: 13.333, height: 7.5 })
pptx.layout = 'WIDE'
pptx.author = 'UFM'
pptx.title = 'UFM — University Fee Management'

// ─── Slide 1 ─────────────────────────────────────────────────────────────────
{
  const s = pptx.addSlide()
  s.addShape('rect', { x: 0, y: 0, w: 13.333, h: 7.5, fill: { color: C.white } })
  chrome(s, 'Why this project exists')
  s.addText('Manual fee operations vs automated UFM', {
    x: 0.4, y: 0.86, w: 12.5, h: 0.3,
    fontFace: 'Calibri', fontSize: 13, color: C.muted, italic: true,
  })

  s.addShape('roundRect', { x: 0.4, y: 1.28, w: 6.15, h: 3.55, fill: { color: 'FEF2F2' }, rectRadius: 0.1 })
  s.addText('Manual work today', {
    x: 0.6, y: 1.4, w: 5.8, h: 0.32, fontFace: 'Calibri', fontSize: 16, bold: true, color: C.red,
  })
  bullets(s, [
    'Excel sheets + WhatsApp for 6-year MBBS fee tracking',
    'Pending vs paid mixed across USD / INR / RUB',
    'No single view of who owes what, by university / session / year',
    'Receipts, installments, and counsellor notes live in different places',
    'Exports and edits cannot be audited with location or IP',
    'University and student have no self-serve portal',
  ], { x: 0.6, y: 1.78, w: 5.8, h: 2.9, size: 13 })

  s.addShape('roundRect', { x: 6.75, y: 1.28, w: 6.15, h: 3.55, fill: { color: 'ECFDF5' }, rectRadius: 0.1 })
  s.addText('What UFM automates', {
    x: 6.95, y: 1.4, w: 5.8, h: 0.32, fontFace: 'Calibri', fontSize: 16, bold: true, color: C.green,
  })
  bullets(s, [
    'One live ledger: Fixed − Received = Pending (credit if overpaid)',
    'Four role portals: Super Admin, Admin, University, Student',
    'Filters, reports, notify (email / WhatsApp), CSV export',
    'Edit of student records locked until Super Admin approves',
    'GPS location required before exporting sensitive data',
    'Built to stay fast from ~70 records to 1 lakh students',
  ], { x: 6.95, y: 1.78, w: 5.8, h: 2.9, size: 13 })

  pill(s, 'Admissions & fee ops', 0.4, 5.0, 2.4)
  pill(s, 'Counsellors / branches', 2.95, 5.0, 2.4)
  pill(s, 'University finance', 5.5, 5.0, 2.4)
  pill(s, 'Students & parents', 8.05, 5.0, 2.4)
  pill(s, 'Leadership / audit', 10.6, 5.0, 2.3)

  if (exists('01-login.png')) {
    s.addImage({ path: img('01-login.png'), x: 0.4, y: 5.42, w: 12.5, h: 1.75 })
  }
}

// ─── Slide 2 ─────────────────────────────────────────────────────────────────
{
  const s = pptx.addSlide()
  s.addShape('rect', { x: 0, y: 0, w: 13.333, h: 7.5, fill: { color: C.white } })
  chrome(s, 'Super Admin  ·  full access & governance')

  bullets(s, [
    'Sees every university, session, and year — executive dashboard + analytics',
    'Creates / edits / deactivates Admin and University-portal users',
    'Approves or rejects Admin “edit student” requests (records stay frozen until then)',
    'Activity audit log: who changed fees, who exported, IP + location',
    'Can open any student, update fees, and download reports across the estate',
  ], { x: 0.4, y: 0.88, w: 6.2, h: 2.15, size: 13 })

  s.addShape('roundRect', { x: 6.85, y: 0.88, w: 6.05, h: 2.15, fill: { color: C.bg }, rectRadius: 0.08 })
  s.addText('Access model', {
    x: 7.05, y: 1.0, w: 5.7, h: 0.28, fontFace: 'Calibri', fontSize: 13, bold: true, color: C.navy,
  })
  bullets(s, [
    'Highest privilege — not limited by Admin permission chips',
    'Assigns granular rights to Admins (edit, fees, delete, reports)',
    'Owns university viewer accounts (read-only tenants)',
    'Only role that unlocks frozen student edits',
  ], { x: 7.05, y: 1.32, w: 5.7, h: 1.6, size: 12 })

  if (exists('02-super-admin-dashboard.png')) {
    s.addImage({ path: img('02-super-admin-dashboard.png'), x: 0.4, y: 3.18, w: 6.3, h: 3.95 })
  }
  if (exists('03-super-admin-admins.png')) {
    s.addImage({ path: img('03-super-admin-admins.png'), x: 6.85, y: 3.18, w: 6.05, h: 3.95 })
  }
}

// ─── Slide 3 ─────────────────────────────────────────────────────────────────
{
  const s = pptx.addSlide()
  s.addShape('rect', { x: 0, y: 0, w: 13.333, h: 7.5, fill: { color: C.white } })
  chrome(s, 'Admin panel  ·  day-to-day operations')

  s.addText('Can do', {
    x: 0.4, y: 0.86, w: 6.3, h: 0.28, fontFace: 'Calibri', fontSize: 14, bold: true, color: C.green,
  })
  bullets(s, [
    'Add students, update installment-wise fees, attach payment proofs',
    'Notify pending students (email / WhatsApp)',
    'Clearance: exchange-rate approval for INR conversion',
    'Universities, sessions, reports, payment ledger',
    'Export CSV of the current filter (up to 20,000 rows)',
  ], { x: 0.4, y: 1.16, w: 6.3, h: 1.85, size: 12 })

  s.addText('Limitations', {
    x: 6.9, y: 0.86, w: 6.0, h: 0.28, fontFace: 'Calibri', fontSize: 14, bold: true, color: C.amber,
  })
  bullets(s, [
    'Cannot create Super Admins or change global policy',
    'Student profile edit is locked until Super Admin approves the request',
    'Cannot see another university if scoped (future multi-uni)',
    'SMS notify is marked coming soon',
    'Export is blocked unless browser location permission is granted',
  ], { x: 6.9, y: 1.16, w: 6.0, h: 1.85, size: 12 })

  if (exists('09-admin-students.png')) {
    s.addImage({ path: img('09-admin-students.png'), x: 0.4, y: 3.15, w: 6.3, h: 3.98 })
  }
  if (exists('10-admin-student-profile.png')) {
    s.addImage({ path: img('10-admin-student-profile.png'), x: 6.85, y: 3.15, w: 6.05, h: 3.98 })
  }
}

// ─── Slide 4 ─────────────────────────────────────────────────────────────────
{
  const s = pptx.addSlide()
  s.addShape('rect', { x: 0, y: 0, w: 13.333, h: 7.5, fill: { color: C.white } })
  chrome(s, 'University portal  ·  view-only tenant')

  s.addText('Features', {
    x: 0.4, y: 0.86, w: 6.3, h: 0.28, fontFace: 'Calibri', fontSize: 14, bold: true, color: C.green,
  })
  bullets(s, [
    'Dashboard of that university only: students, paid, pending, excess',
    'Student list with year, fixed, received, pending',
    'Open a student profile in read-only mode (eye icon)',
    'Multi-currency totals (USD / INR / RUB kept separate)',
  ], { x: 0.4, y: 1.16, w: 6.3, h: 1.7, size: 13 })

  s.addText('Hard limits', {
    x: 6.9, y: 0.86, w: 6.0, h: 0.28, fontFace: 'Calibri', fontSize: 14, bold: true, color: C.red,
  })
  bullets(s, [
    'UI badge: “View only — no edits”',
    'No Add / Edit / Delete student',
    'No fee update, no notify, no clearance, no exports of other unis',
    'API also blocks PATCH/DELETE for this role',
    'Cannot see Super Admin, Admins, or other universities',
  ], { x: 6.9, y: 1.16, w: 6.0, h: 1.7, size: 13 })

  if (exists('15-university-dashboard.png')) {
    s.addImage({ path: img('15-university-dashboard.png'), x: 0.4, y: 3.05, w: 6.3, h: 4.08 })
  }
  if (exists('16-university-students.png')) {
    s.addImage({ path: img('16-university-students.png'), x: 6.85, y: 3.05, w: 6.05, h: 4.08 })
  }
}

// ─── Slide 5 ─────────────────────────────────────────────────────────────────
{
  const s = pptx.addSlide()
  s.addShape('rect', { x: 0, y: 0, w: 13.333, h: 7.5, fill: { color: C.white } })
  chrome(s, 'Student panel  ·  self-serve fees')

  s.addText('Features', {
    x: 0.4, y: 0.86, w: 6.3, h: 0.28, fontFace: 'Calibri', fontSize: 14, bold: true, color: C.green,
  })
  bullets(s, [
    'Login with SDM ID + registered phone (account created on first login)',
    'My Profile: session, year, university, masked passport',
    'Fee Details: year-wise current vs previous, received, dues, pending',
    'Payment history and in-app notifications (e.g. pending-fee alerts)',
  ], { x: 0.4, y: 1.16, w: 6.3, h: 1.7, size: 13 })

  s.addText('Limitations', {
    x: 6.9, y: 0.86, w: 6.0, h: 0.28, fontFace: 'Calibri', fontSize: 14, bold: true, color: C.amber,
  })
  bullets(s, [
    'Cannot edit profile, fees, or documents',
    'Cannot pay inside the portal yet (view ledger only)',
    'Settings “save” is not persisted',
    'Must use rus-sdm- prefix on login; empty phone = cannot sign in',
    'No access to admin, reports, or other students’ data (intended)',
  ], { x: 6.9, y: 1.16, w: 6.0, h: 1.7, size: 13 })

  if (exists('18-student-profile.png')) {
    s.addImage({ path: img('18-student-profile.png'), x: 0.4, y: 3.05, w: 6.3, h: 4.08 })
  }
  if (exists('19-student-fees.png')) {
    s.addImage({ path: img('19-student-fees.png'), x: 6.85, y: 3.05, w: 6.05, h: 4.08 })
  }
}

// ─── Slide 6 ─────────────────────────────────────────────────────────────────
{
  const s = pptx.addSlide()
  s.addShape('rect', { x: 0, y: 0, w: 13.333, h: 7.5, fill: { color: C.white } })
  chrome(s, 'Technical stack, security & fee algorithm')

  s.addShape('roundRect', { x: 0.4, y: 0.9, w: 4.15, h: 2.55, fill: { color: C.bg }, rectRadius: 0.08 })
  s.addText('Stack', {
    x: 0.55, y: 1.0, w: 3.9, h: 0.28, fontFace: 'Calibri', fontSize: 14, bold: true, color: C.navy,
  })
  bullets(s, [
    'Frontend: React + Vite + TypeScript',
    'API: Node.js Express',
    'Database: MongoDB (indexed)',
    'Auth: JWT + bcrypt (staff passwords)',
    'Deploy: VPS / Nginx / PM2',
  ], { x: 0.55, y: 1.32, w: 3.9, h: 2.0, size: 12 })

  s.addShape('roundRect', { x: 4.7, y: 0.9, w: 4.15, h: 2.55, fill: { color: C.bg }, rectRadius: 0.08 })
  s.addText('Fee algorithm', {
    x: 4.85, y: 1.0, w: 3.9, h: 0.28, fontFace: 'Calibri', fontSize: 14, bold: true, color: C.navy,
  })
  s.addText('Pending  =  Fixed  −  Received', {
    x: 4.85, y: 1.36, w: 3.9, h: 0.32, fontFace: 'Consolas', fontSize: 13, bold: true, color: C.indigo,
  })
  bullets(s, [
    'Received is never negative',
    'Overpay → negative pending (excess / credit)',
    'Currencies never blended: USD, INR, RUB stay separate',
    'Status: pending / partial / paid / excess',
  ], { x: 4.85, y: 1.72, w: 3.9, h: 1.6, size: 12 })

  s.addShape('roundRect', { x: 8.98, y: 0.9, w: 3.95, h: 2.55, fill: { color: C.bg }, rectRadius: 0.08 })
  s.addText('Security & audit', {
    x: 9.13, y: 1.0, w: 3.7, h: 0.28, fontFace: 'Calibri', fontSize: 14, bold: true, color: C.navy,
  })
  bullets(s, [
    'Role-based routes (4 portals)',
    'Helmet + CORS on the API',
    'Passport masked in UI',
    'Export requires GPS location',
    'Every export / fee change logged',
  ], { x: 9.13, y: 1.32, w: 3.7, h: 2.0, size: 12 })

  s.addText('Data download with location lock: browser geolocation is mandatory. If the user denies GPS, Excel/CSV export is refused and nothing is written. Successful exports store admin name, timestamp, IP, and GPS lat/long in Activity Audit Logs.', {
    x: 0.4, y: 3.55, w: 12.5, h: 0.7,
    fontFace: 'Calibri', fontSize: 13, color: C.slate,
  })

  if (exists('06-super-admin-logs.png')) {
    s.addImage({ path: img('06-super-admin-logs.png'), x: 0.4, y: 4.28, w: 6.3, h: 2.85 })
  }
  if (exists('12-admin-reports.png')) {
    s.addImage({ path: img('12-admin-reports.png'), x: 6.85, y: 4.28, w: 6.05, h: 2.85 })
  }
}

await pptx.writeFile({ fileName: OUT })
console.log('Wrote', OUT)
