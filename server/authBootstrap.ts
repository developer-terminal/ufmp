import bcrypt from 'bcryptjs'
import { User, University, AppSettings } from './models.js'

const ADMIN_DELETE_GRANT_KEY = 'grant-admin-delete-students-v1'

/** One-time: older installs stored canDeleteStudents:false as the default, not an explicit deny. */
export async function grantAdminStudentDeletePermission() {
  const already = await AppSettings.findOne({ key: ADMIN_DELETE_GRANT_KEY }).lean()
  if (already) return
  const result = await User.updateMany(
    {
      role: 'admin',
      'permissions.canEditStudents': { $ne: false },
    },
    { $set: { 'permissions.canDeleteStudents': true } },
  )
  try {
    await AppSettings.create({ key: ADMIN_DELETE_GRANT_KEY })
  } catch {
    // Unique key already inserted by a concurrent boot.
  }
  const n = Number(result.modifiedCount || 0)
  if (n > 0) {
    console.log(`[bootstrap] enabled student delete for ${n} admin user(s)`)
  }
}

const KNOWN_DEFAULTS = [
  { email: 'admin@ruseducation.in', password: 'admin', envPassword: 'BOOTSTRAP_ADMIN_PASSWORD' },
  { email: 'superadmin@ruseducation.in', password: 'superadmin', envPassword: 'BOOTSTRAP_SUPERADMIN_PASSWORD' },
  { email: 'university@ruseducation.in', password: 'university', envPassword: 'BOOTSTRAP_UNIVERSITY_PASSWORD' },
] as const

function requiredBootstrapPassword(value: string | undefined, label: string) {
  if (!value || value.length < 12) {
    throw new Error(`${label} must be set and at least 12 characters when creating a bootstrap user`)
  }
  return value
}

async function createStaffUser(input: {
  name: string
  email: string
  password: string
  role: 'admin' | 'super-admin' | 'university'
  universityId?: string
  universityCode?: string
  universityName?: string
}) {
  const exists = await User.exists({ email: input.email })
  if (exists) return
  await User.create({
    name: input.name,
    email: input.email,
    passwordHash: await bcrypt.hash(input.password, 12),
    role: input.role,
    status: 'active',
    tokenVersion: 0,
    universityId: input.universityId,
    universityCode: input.universityCode,
    universityName: input.universityName,
    permissions: input.role === 'university'
      ? { readOnly: true }
      : {
          canEditStudents: true,
          canUpdateFees: true,
          canDeleteStudents: true,
          canManageUniversities: true,
          canViewReports: true,
          canProcessClearance: true,
        },
  })
  console.log(`[bootstrap] created ${input.role} user ${input.email}`)
}

/** Existing installs keep their hashes. Known default passwords are rotated only when a bootstrap password env is set. */
export async function warnOrRotateKnownDefaultPasswords() {
  for (const row of KNOWN_DEFAULTS) {
    const user = await User.findOne({ email: row.email }).select('+passwordHash tokenVersion').exec()
    if (!user?.passwordHash) continue
    const stillDefault = await bcrypt.compare(row.password, user.passwordHash)
    if (!stillDefault) continue

    const nextPassword = process.env[row.envPassword]
    if (nextPassword && nextPassword.length >= 12) {
      user.passwordHash = await bcrypt.hash(nextPassword, 12)
      user.tokenVersion = Number(user.tokenVersion || 0) + 1
      await user.save()
      console.warn(`[bootstrap] rotated known default password for ${row.email}`)
      continue
    }
    console.warn(
      `[bootstrap] ${row.email} still uses a documented default password. Set ${row.envPassword} (min 12 chars) to rotate it.`,
    )
  }
}

export async function ensureBootstrapUsers() {
  const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL
  const adminPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD
  if (adminEmail && adminPassword) {
    await createStaffUser({
      name: 'Administrator',
      email: adminEmail.toLowerCase(),
      password: requiredBootstrapPassword(adminPassword, 'BOOTSTRAP_ADMIN_PASSWORD'),
      role: 'admin',
    })
  }

  const superEmail = process.env.BOOTSTRAP_SUPERADMIN_EMAIL
  const superPassword = process.env.BOOTSTRAP_SUPERADMIN_PASSWORD
  if (superEmail && superPassword) {
    await createStaffUser({
      name: 'Super Administrator',
      email: superEmail.toLowerCase(),
      password: requiredBootstrapPassword(superPassword, 'BOOTSTRAP_SUPERADMIN_PASSWORD'),
      role: 'super-admin',
    })
  }

  const uniEmail = process.env.BOOTSTRAP_UNIVERSITY_EMAIL
  const uniPassword = process.env.BOOTSTRAP_UNIVERSITY_PASSWORD
  if (uniEmail && uniPassword) {
    let universityCode = 'MSU'
    let universityName = 'Mari State University'
    let universityId: string | undefined
    const uni = await University.findOne({
      $or: [{ code: 'MSU' }, { name: /mari state/i }],
    }).lean()
    if (uni) {
      universityCode = String(uni.code || universityCode)
      universityName = String(uni.name || universityName)
      universityId = String(uni._id)
    }
    await createStaffUser({
      name: `${universityName} Portal`,
      email: uniEmail.toLowerCase(),
      password: requiredBootstrapPassword(uniPassword, 'BOOTSTRAP_UNIVERSITY_PASSWORD'),
      role: 'university',
      universityId,
      universityCode,
      universityName,
    })
  }

  await warnOrRotateKnownDefaultPasswords()
  await grantAdminStudentDeletePermission()

  const anyUser = await User.exists({})
  if (!anyUser) {
    console.warn(
      '[bootstrap] No users in the database. Create the first Super Admin with POST /api/auth/bootstrap-admin or set BOOTSTRAP_SUPERADMIN_EMAIL and BOOTSTRAP_SUPERADMIN_PASSWORD.',
    )
  }
}
