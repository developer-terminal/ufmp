import fs from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

const BASE = process.env.UFM_WEB || 'http://localhost:5174'
const API = process.env.UFM_API || 'http://localhost:4000'
const OUT = path.resolve('docs/gamma-ppt/screenshots')
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'

function requiredCred(name) {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Set ${name} before capturing screenshots. Do not hardcode portal passwords in this script.`)
  }
  return value
}

fs.mkdirSync(OUT, { recursive: true })

async function login(identifier, password) {
  const res = await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${identifier}: ${body.error || res.status}`)
  return body
}

async function injectAuth(page, data) {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.evaluate((payload) => {
    localStorage.clear()
    localStorage.setItem('feeflow-token', payload.token)
    localStorage.setItem('feeflow-role', payload.user.role)
    localStorage.setItem('feeflow-user', JSON.stringify({
      id: payload.user.id,
      name: payload.user.name,
      email: payload.user.email,
      role: payload.user.role,
      studentId: payload.user.studentId,
      universityId: payload.user.universityId,
      universityCode: payload.user.universityCode,
      universityName: payload.user.universityName,
    }))
  }, data)
}

async function shot(page, route, filename) {
  await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.waitForSelector('h1, h2, table, [data-slot="card"]', { timeout: 20000 }).catch(() => {})
  await new Promise((r) => setTimeout(r, 1600))
  await page.evaluate(() => {
    document.querySelectorAll('[role="status"], .toaster, [data-sonner-toaster]').forEach((el) => {
      el.style.display = 'none'
    })
  })
  const dest = path.join(OUT, filename)
  await page.screenshot({ path: dest, fullPage: true })
  console.log('saved', filename)
}

async function studentLogin() {
  const email = process.env.CAPTURE_STUDENT_EMAIL
  const password = process.env.CAPTURE_STUDENT_PASSWORD
  if (email && password) {
    return login(email, password)
  }
  const sdmId = process.env.CAPTURE_STUDENT_SDM
  const phone = process.env.CAPTURE_STUDENT_PHONE
  if (sdmId && phone) {
    return login(sdmId, phone)
  }
  throw new Error('Set CAPTURE_STUDENT_EMAIL/PASSWORD or CAPTURE_STUDENT_SDM/PHONE')
}

async function firstStudentPath(token) {
  const res = await fetch(`${API}/api/students?limit=1&page=1`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await res.json()
  const row = data.items?.[0]
  if (!row) return null
  const id = String(row.sdmId || row.id).replace(/^rus-sdm-/i, '')
  return id
}

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: true,
  defaultViewport: { width: 1440, height: 900 },
  args: ['--disable-gpu', '--no-sandbox', '--window-size=1440,900'],
})
const page = await browser.newPage()
page.setDefaultTimeout(30000)

try {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => {
    document.querySelectorAll('p').forEach((p) => {
      if ((p.textContent || '').includes('Showcase student')) p.style.display = 'none'
    })
  })
  await new Promise((r) => setTimeout(r, 800))
  await page.screenshot({ path: path.join(OUT, '01-login.png'), fullPage: true })
  console.log('saved 01-login.png')

  const superAdmin = await login(requiredCred('CAPTURE_SUPERADMIN_EMAIL'), requiredCred('CAPTURE_SUPERADMIN_PASSWORD'))
  await injectAuth(page, superAdmin)
  await shot(page, '/super-admin', '02-super-admin-dashboard.png')
  await shot(page, '/super-admin/admins', '03-super-admin-admins.png')
  await shot(page, '/super-admin/edit-requests', '04-super-admin-edit-requests.png')
  await shot(page, '/super-admin/students', '05-super-admin-students.png')
  await shot(page, '/super-admin/logs', '06-super-admin-logs.png')
  await shot(page, '/super-admin/analytics', '07-super-admin-analytics.png')

  const admin = await login(requiredCred('CAPTURE_ADMIN_EMAIL'), requiredCred('CAPTURE_ADMIN_PASSWORD'))
  await injectAuth(page, admin)
  await shot(page, '/admin', '08-admin-dashboard.png')
  await shot(page, '/admin/students', '09-admin-students.png')
  const studentId = await firstStudentPath(admin.token)
  if (studentId) {
    await shot(page, `/admin/students/${studentId}`, '10-admin-student-profile.png')
    await shot(page, `/admin/students/${studentId}/fees`, '11-admin-fee-update.png')
  }
  await shot(page, '/admin/reports', '12-admin-reports.png')
  await shot(page, '/admin/universities', '13-admin-universities.png')
  await shot(page, '/admin/clearance', '14-admin-clearance.png')

  const university = await login(requiredCred('CAPTURE_UNIVERSITY_EMAIL'), requiredCred('CAPTURE_UNIVERSITY_PASSWORD'))
  await injectAuth(page, university)
  await shot(page, '/university', '15-university-dashboard.png')
  await shot(page, '/university/students', '16-university-students.png')
  if (studentId) {
    await shot(page, `/university/students/${studentId}`, '17-university-student-view.png')
  }

  const student = await studentLogin()
  await injectAuth(page, student)
  if (student.user?.studentId) {
    const me = await fetch(`${API}/api/students/${student.user.studentId}`, {
      headers: { Authorization: `Bearer ${student.token}` },
    }).then((r) => r.json()).catch(() => null)
    if (me) {
      await page.evaluate((info) => {
        localStorage.setItem('feeflow-active-student', JSON.stringify(info))
      }, me)
    }
  }
  await shot(page, '/student/profile', '18-student-profile.png')
  await shot(page, '/student/fees', '19-student-fees.png')
  await shot(page, '/student/payments', '20-student-payments.png')
  await shot(page, '/student/notifications', '21-student-notifications.png')
} finally {
  await browser.close()
}

console.log('Screenshots written to', OUT)
