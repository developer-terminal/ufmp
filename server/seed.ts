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

// Seed Admin & Super Admin users
const adminPasswordHash = await bcrypt.hash('admin', 12)
const superAdminPasswordHash = await bcrypt.hash('superadmin', 12)

await User.updateOne(
  { email: 'admin@ruseducation.in' },
  { $set: { name: 'Dr. Rajesh Kumar', email: 'admin@ruseducation.in', passwordHash: adminPasswordHash, role: 'admin' } },
  { upsert: true },
)

await User.updateOne(
  { email: 'superadmin@ruseducation.in' },
  { $set: { name: 'Super Administrator', email: 'superadmin@ruseducation.in', passwordHash: superAdminPasswordHash, role: 'super-admin' } },
  { upsert: true },
)

// Seed default users for all students too so they can log in via User collection if needed
for (const studentData of studentSamples) {
  const student = await Student.findOne({ sdmId: studentData.sdmId }).lean()
  if (student) {
    const studentUserPasswordHash = await bcrypt.hash(studentData.phone.trim(), 12)
    await User.updateOne(
      { email: studentData.email },
      {
        $set: {
          name: studentData.name,
          email: studentData.email,
          passwordHash: studentUserPasswordHash,
          role: 'student',
          studentId: student._id
        }
      },
      { upsert: true }
    )
  }
}

console.log(`Seeded ${universities.length} universities, ${studentSamples.length} students with user profiles, and administrators successfully.`)
await mongoose.disconnect()
