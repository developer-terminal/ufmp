import bcrypt from 'bcryptjs'
import { User, Student } from './models.js'
import { signAccessToken } from './authTokens.js'
import { canonicalSdmId, isEmailIdentifier, isSdmIdentifier, normalizePhone, sdmLookupFilter } from './sdmId.js'

const GENERIC_STUDENT_ERROR = 'Invalid SDM ID or password'
const GENERIC_STAFF_ERROR = 'Invalid email or password'
const DUMMY_HASH_PROMISE = bcrypt.hash('__timing-dummy__', 8)

export type LoginSuccess = {
  token: string
  mustChangePassword: boolean
  user: {
    id: string
    name: string
    email: string
    role: string
    studentId?: unknown
    universityId?: string
    universityCode?: string
    universityName?: string
    managedUniversityCodes?: string[]
    managedLocations?: string[]
  }
}

export class LoginDenied extends Error {
  status: number
  code: string
  constructor(status: number, message: string, code: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

function accountBlocked(status: string | undefined) {
  const value = String(status || 'active').toLowerCase()
  return value === 'inactive' || value === 'suspended'
}

async function dummyCompare(password: string) {
  const hash = await DUMMY_HASH_PROMISE
  await bcrypt.compare(password, hash)
}

async function studentEmail(student: { email?: string; sdmId?: string; _id?: unknown }) {
  const email = String(student.email || '').trim().toLowerCase()
  if (email && email.includes('@')) {
    const taken = await User.exists({ email })
    if (!taken) return email
  }
  return `${canonicalSdmId(String(student.sdmId || '')) || String(student._id)}@students.ufm.local`
}

export async function authenticateLogin(identifierRaw: string, passwordRaw: string): Promise<LoginSuccess> {
  const identifier = identifierRaw.trim()
  const password = passwordRaw.trim()

  if (isEmailIdentifier(identifier)) {
    return authenticateUserByEmail(identifier.toLowerCase(), password)
  }

  if (isSdmIdentifier(identifier)) {
    return authenticateStudentBySdm(identifier, password)
  }

  await dummyCompare(password)
  throw new LoginDenied(401, GENERIC_STAFF_ERROR, 'AUTH_INVALID')
}

async function authenticateUserByEmail(email: string, password: string): Promise<LoginSuccess> {
  const user = await User.findOne({ email }).select('+passwordHash tokenVersion mustChangePassword status studentId role name email universityId universityCode universityName managedUniversityCodes managedLocations')
  if (!user?.passwordHash) {
    await dummyCompare(password)
    throw new LoginDenied(401, GENERIC_STAFF_ERROR, 'AUTH_INVALID')
  }
  const matches = await bcrypt.compare(password, user.passwordHash)
  if (!matches) {
    throw new LoginDenied(401, GENERIC_STAFF_ERROR, 'AUTH_INVALID')
  }
  if (accountBlocked(user.status)) {
    throw new LoginDenied(403, 'This account is inactive. Contact Super Admin.', 'AUTH_INACTIVE')
  }
  return issueSession(user)
}

async function authenticateStudentBySdm(identifier: string, password: string): Promise<LoginSuccess> {
  const filter = sdmLookupFilter(identifier)
  const student = filter ? await Student.findOne(filter) : null
  if (!student) {
    await dummyCompare(password)
    throw new LoginDenied(401, GENERIC_STUDENT_ERROR, 'AUTH_INVALID')
  }

  let user = await User.findOne({ studentId: student._id }).select('+passwordHash tokenVersion mustChangePassword status studentId role name email universityId universityCode universityName')
  const phone = normalizePhone(String(student.phone || (student as { contact?: string }).contact || ''))
  const input = normalizePhone(password)

  if (!user) {
    if (!phone || phone !== input) {
      await dummyCompare(password)
      throw new LoginDenied(401, GENERIC_STUDENT_ERROR, 'AUTH_INVALID')
    }
    user = await User.create({
      name: student.name || (student as { studentName?: string }).studentName || 'Student',
      email: await studentEmail(student),
      passwordHash: await bcrypt.hash(password, 12),
      role: 'student',
      studentId: student._id,
      status: 'active',
      tokenVersion: 0,
      mustChangePassword: true,
      universityId: (student as { universityId?: string }).universityId,
      universityCode: (student as { universityCode?: string }).universityCode,
      universityName: (student as { university?: string }).university,
    })
    return issueSession(user)
  }

  if (!user.universityCode && (student as { universityCode?: string }).universityCode) {
    user.universityCode = (student as { universityCode?: string }).universityCode
    user.universityId = (student as { universityId?: string }).universityId
    user.universityName = (student as { university?: string }).university
    await user.save()
  }

  if (accountBlocked(user.status)) {
    throw new LoginDenied(403, 'This account is inactive. Contact Super Admin.', 'AUTH_INACTIVE')
  }

  if (!user.passwordHash || !await bcrypt.compare(password, user.passwordHash)) {
    throw new LoginDenied(401, GENERIC_STUDENT_ERROR, 'AUTH_INVALID')
  }

  return issueSession(user)
}

function issueSession(user: {
  id: string
  name: string
  email: string
  role: string
  studentId?: unknown
  universityId?: string
  universityCode?: string
  universityName?: string
  managedUniversityCodes?: string[]
  managedLocations?: string[]
  tokenVersion?: number
  mustChangePassword?: boolean
}): LoginSuccess {
  const token = signAccessToken(user.id, Number(user.tokenVersion || 0))
  return {
    token,
    mustChangePassword: Boolean(user.mustChangePassword),
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      studentId: user.studentId,
      universityId: user.universityId,
      universityCode: user.universityCode,
      universityName: user.universityName,
      managedUniversityCodes: user.managedUniversityCodes,
      managedLocations: user.managedLocations,
    },
  }
}
