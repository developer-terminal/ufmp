import 'dotenv/config'
import dns from 'node:dns'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import { universities } from '../src/data/universities.js'

const uri = process.env.MONGODB_URI
if (!uri) throw new Error('MONGODB_URI is required')
if (process.env.DNS_SERVERS) dns.setServers(process.env.DNS_SERVERS.split(',').map((server) => server.trim()))

const universitySchema = new mongoose.Schema({}, { strict: false, collection: 'universities' })
const University = mongoose.model('SeedUniversity', universitySchema)
const studentSchema = new mongoose.Schema({}, { strict: false, collection: 'students' })
const Student = mongoose.model('SeedStudent', studentSchema)
const userSchema = new mongoose.Schema({}, { strict: false, collection: 'users' })
const User = mongoose.model('SeedUser', userSchema)
const paymentSchema = new mongoose.Schema({}, { strict: false, collection: 'payments' })
const _Payment = mongoose.model('SeedPayment', paymentSchema)

await mongoose.connect(uri)

// Seed universities
await University.bulkWrite(universities.map((university) => ({
  updateOne: {
    filter: { id: university.id },
    update: { $set: { ...university, active: true } },
    upsert: true,
  },
})))

const selectedUniversities = await University.find().lean()
const universityByCode = new Map(selectedUniversities.map((university) => [university.code as string, university]))

// The 6 active demo students matching mockData.ts
const studentSamples = [
  {
    sdmId: 'rus-sdm-10023',
    name: 'Aarav Sharma',
    email: 'aarav.sharma@sdm.ac.in',
    phone: '+91 98765 10023',
    passportNumber: 'A1234567',
    universityCode: 'OSMU', // Orenburg State Medical University
  },
  {
    sdmId: 'rus-sdm-10045',
    name: 'Priya Patel',
    email: 'priya.patel@sdm.ac.in',
    phone: '+91 98765 10045',
    passportNumber: 'P7654321',
    universityCode: 'MSU', // Mari State University
  },
  {
    sdmId: 'rus-sdm-10061',
    name: 'Rahul Kumar',
    email: 'rahul.kumar@sdm.ac.in',
    phone: '+91 98765 10061',
    passportNumber: 'R9876543',
    universityCode: 'KSU', // Kazan State University
  },
  {
    sdmId: 'rus-sdm-10088',
    name: 'Ananya Nair',
    email: 'ananya.nair@sdm.ac.in',
    phone: '+91 98765 10088',
    passportNumber: 'A8888888',
    universityCode: 'PSMU', // Perm State Medical University
  },
  {
    sdmId: 'rus-sdm-10101',
    name: 'Vikram Kulkarni',
    email: 'vikram.kulkarni@sdm.ac.in',
    phone: '+91 98765 10101',
    passportNumber: 'V1111111',
    universityCode: 'PSU', // Penza State University
  },
  {
    sdmId: 'rus-sdm-10202',
    name: 'Sneha Rao',
    email: 'sneha.rao@sdm.ac.in',
    phone: '+91 98765 10202',
    passportNumber: 'S2222222',
    universityCode: 'OSMU', // Orenburg
  }
]

await Student.bulkWrite(studentSamples.map((student) => ({
  updateOne: {
    filter: { sdmId: student.sdmId },
    update: {
      $set: {
        sdmId: student.sdmId,
        name: student.name,
        email: student.email,
        phone: student.phone,
        passportNumber: student.passportNumber,
        address: 'MG Road, Residency Building, India',
        state: 'Maharashtra',
        city: 'Mumbai',
        pinCode: '400001',
        father: { name: `Mr. ${student.name.split(' ')[0]} Father`, phone: '+91 98765 99999', email: 'father@sdm.ac.in' },
        mother: { name: `Mrs. ${student.name.split(' ')[0]} Mother`, phone: '+91 98765 88888', email: 'mother@sdm.ac.in' },
        universityId: universityByCode.get(student.universityCode)?._id,
        session: '2026-27',
        admissionType: 'fresh',
        packageType: 'yearly',
        paymentStatus: 'pending',
        feeOverrides: {},
      },
    },
    upsert: true,
  },
})))

// Staff users are created only from BOOTSTRAP_* env vars (never hardcoded passwords).
const bootstrapAdminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL
const bootstrapAdminPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD
const bootstrapSuperEmail = process.env.BOOTSTRAP_SUPERADMIN_EMAIL
const bootstrapSuperPassword = process.env.BOOTSTRAP_SUPERADMIN_PASSWORD

if (bootstrapAdminEmail && bootstrapAdminPassword && bootstrapAdminPassword.length >= 12) {
  await User.updateOne(
    { email: bootstrapAdminEmail.toLowerCase() },
    {
      $setOnInsert: {
        name: 'Dr. Rajesh Kumar',
        email: bootstrapAdminEmail.toLowerCase(),
        passwordHash: await bcrypt.hash(bootstrapAdminPassword, 12),
        role: 'admin',
        status: 'active',
        tokenVersion: 0,
      },
    },
    { upsert: true },
  )
  console.log(`[seed] admin user ensured: ${bootstrapAdminEmail}`)
} else {
  console.log('[seed] skipping admin user (set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD, min 12 chars)')
}

if (bootstrapSuperEmail && bootstrapSuperPassword && bootstrapSuperPassword.length >= 12) {
  await User.updateOne(
    { email: bootstrapSuperEmail.toLowerCase() },
    {
      $setOnInsert: {
        name: 'Super Administrator',
        email: bootstrapSuperEmail.toLowerCase(),
        passwordHash: await bcrypt.hash(bootstrapSuperPassword, 12),
        role: 'super-admin',
        status: 'active',
        tokenVersion: 0,
      },
    },
    { upsert: true },
  )
  console.log(`[seed] super-admin user ensured: ${bootstrapSuperEmail}`)
} else {
  console.log('[seed] skipping super-admin user (set BOOTSTRAP_SUPERADMIN_EMAIL and BOOTSTRAP_SUPERADMIN_PASSWORD, min 12 chars)')
}

console.log(`Seeded ${universities.length} universities and ${studentSamples.length} students. Student portal logins are created on first SDM+phone sign-in and require an immediate password change.`)
await mongoose.disconnect()
