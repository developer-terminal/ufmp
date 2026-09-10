import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const count = Number(process.argv[2] || 2500)
const header = [
  'S.No.', 'Session', 'Course', 'Branch', 'Counsellor', 'Student Name', 'Admission Type',
  'SDM ID', 'Mode', 'Currency', 'Fixed', 'Received', 'Pending', 'Phone', 'Email', 'University', 'Year',
].join(',')

const lines = [header]
for (let i = 1; i <= count; i++) {
  lines.push([
    i,
    '',
    'MBBS',
    'Delhi',
    'Agent',
    `Load Student ${i}`,
    'Fresh',
    `cli-load-${i}`,
    'Per Year',
    'USD',
    6500,
    1000,
    5500,
    '9876543210',
    `load${i}@example.com`,
    '',
    '',
  ].join(','))
}

const out = process.argv[3] || path.join(os.tmpdir(), `ufmp-import-${count}.csv`)
fs.writeFileSync(out, `${lines.join('\n')}\n`)
console.log(out)
