import 'dotenv/config'
import dns from 'node:dns'
import fs from 'node:fs'
import path from 'node:path'
import mongoose from 'mongoose'
import { universities } from '../src/data/universities.js'

const uri = process.env.MONGODB_URI
if (!uri) throw new Error('MONGODB_URI is required')
if (process.env.DNS_SERVERS) dns.setServers(process.env.DNS_SERVERS.split(',').map((server) => server.trim()))

const universitySchema = new mongoose.Schema({}, { strict: false, collection: 'universities' })
const University = mongoose.model('RealSeedUniversity', universitySchema)

const studentSchema = new mongoose.Schema({}, { strict: false, collection: 'students' })
const Student = mongoose.model('RealSeedStudent', studentSchema)

const activitySchema = new mongoose.Schema({}, { strict: false, collection: 'activities' })
const ActivityLog = mongoose.model('RealSeedActivity', activitySchema)

console.log('Connecting to MongoDB Atlas...')
await mongoose.connect(uri)
console.log('Connected to MongoDB database:', mongoose.connection.name)

// Clear existing collections
console.log('Wiping existing student, university, and activity data from MongoDB...')
await University.deleteMany({})
await Student.deleteMany({})
await ActivityLog.deleteMany({})

// Seed 8 active detailed universities
console.log(`Seeding ${universities.length} active universities...`)
await University.insertMany(
  universities.map((u) => ({
    ...u,
    status: 'active',
    studentsCount: u.name === 'Mari State University' ? 1115 : 0
  }))
)

// Seed 1,115 real student records from mari_students.json
const jsonPath = path.join(process.cwd(), 'server', 'mari_students.json')
if (fs.existsSync(jsonPath)) {
  const jsonRaw = fs.readFileSync(jsonPath, 'utf-8')
  const realStudents = JSON.parse(jsonRaw)
  console.log(`Seeding ${realStudents.length} real student records into MongoDB Atlas...`)
  
  // Insert in batches of 200
  const batchSize = 200
  for (let i = 0; i < realStudents.length; i += batchSize) {
    const batch = realStudents.slice(i, i + batchSize)
    await Student.insertMany(batch)
    console.log(`Inserted batch ${Math.floor(i / batchSize) + 1} / ${Math.ceil(realStudents.length / batchSize)}`)
  }
} else {
  console.error('Error: mari_students.json file not found!')
}

// Log initial seeding activity
await ActivityLog.create({
  id: `act-seed-${Date.now()}`,
  adminName: 'Super Admin System',
  adminEmail: 'superadmin@ruseducation.in',
  action: 'DATABASE_SEED',
  description: 'Seeded 1,115 real Mari State University student records and 8 active universities into MongoDB Atlas',
  timestamp: new Date().toISOString(),
  ipAddress: '127.0.0.1',
  location: 'New Delhi, India (System Auto-Seed)'
})

console.log('SUCCESS: MongoDB Atlas has been freshly seeded with real Mari State University data!')
process.exit(0)
