/**
 * Seed Mari State University students from the corrected CSV
 */

require('dns').setServers(['8.8.8.8', '1.1.1.1']);
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

const MONGO_URI = 'mongodb+srv://FeeFlowFF:Z0H3tRWSEn9jXUIz@feeflow.scf0iv2.mongodb.net/feeflow?appName=FeeFlow';
const CSV_PATH = path.join(__dirname, 'University_Fees_2026-27.csv');

function parseCSV(content) {
  const lines = content.trim().split('\n');
  const headers = lines[0].split(',').map(h => h.trim());
  return lines.slice(1).map(line => {
    // Handle CSV values that may contain commas in quotes
    const values = [];
    let cur = '', inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { inQ = !inQ; }
      else if (ch === ',' && !inQ) { values.push(cur.trim()); cur = ''; }
      else { cur += ch; }
    }
    values.push(cur.trim());
    const obj = {};
    headers.forEach((h, i) => { obj[h] = (values[i] || '').trim(); });
    return obj;
  });
}

function num(v) {
  if (!v || v === '') return 0;
  const n = parseFloat(v);
  return isNaN(n) ? 0 : n;
}

function parseDate(v) {
  if (!v || v === '') return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

const studentSchema = new mongoose.Schema({
  srNo: String, session: String, yearOfStudy: String,
  branch: String, counsellor: String, contact: String,
  studentName: String, admissionType: String, sdmId: String,
  mode: String, currency: String,
  university: { type: String, default: 'Mari State University' },
  universityCode: { type: String, default: 'MSU' },
  status: String, remark: String,
  paidInUniv_1stSem: Number, paidInUniv_2ndSem: Number,
  yearFees: [{
    academicYear: String,
    tuitionFixed: Number, tuitionReceived: Number, tuitionPending: Number,
    hostelFixed: Number, hostelReceived: Number, hostelPending: Number,
    messFixed: Number, messReceived: Number, messPending: Number,
    combinedFixed: Number, combinedReceived: Number, combinedPending: Number,
    refund: Number,
    _id: false
  }],
  installments: [{
    installmentNo: Number, date: Date,
    rate: Number, amount: Number,
    mode: String, retainBy: String,
    _id: false
  }],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { strict: false });

const Student = mongoose.model('Student', studentSchema, 'students');

async function seed() {
  console.log('Connecting...');
  await mongoose.connect(MONGO_URI);
  console.log('Connected!');

  const del = await Student.deleteMany({ universityCode: 'MSU' });
  console.log(`Cleared ${del.deletedCount} existing MSU records`);

  const csvContent = fs.readFileSync(CSV_PATH, 'utf-8');
  const rows = parseCSV(csvContent);
  console.log(`Parsed ${rows.length} rows`);

  let totalInserted = 0;
  let errors = 0;

  for (let i = 0; i < rows.length; i += 50) {
    const batch = rows.slice(i, i + 50).map(r => {
      const yearFees = [];

      if (r.y2223_tuitionFixed || r.y2223_tuitionReceived) {
        yearFees.push({
          academicYear: '2022-23',
          tuitionFixed: num(r.y2223_tuitionFixed), tuitionReceived: num(r.y2223_tuitionReceived), tuitionPending: num(r.y2223_tuitionPending),
          hostelFixed: num(r.y2223_hostelFixed), hostelReceived: num(r.y2223_hostelReceived), hostelPending: num(r.y2223_hostelPending),
          messFixed: num(r.y2223_messFixed), messReceived: num(r.y2223_messReceived), messPending: num(r.y2223_messPending),
          combinedFixed: 0, combinedReceived: 0, combinedPending: 0, refund: num(r.y2223_refund),
        });
      }
      if (r.y2324_tuitionFixed || r.y2324_combined_fixed) {
        yearFees.push({
          academicYear: '2023-24',
          tuitionFixed: num(r.y2324_tuitionFixed), tuitionReceived: num(r.y2324_tuitionReceived), tuitionPending: num(r.y2324_tuitionPending),
          hostelFixed: 0, hostelReceived: 0, hostelPending: 0,
          messFixed: num(r.y2324_messFixed), messReceived: num(r.y2324_messReceived), messPending: num(r.y2324_messPending),
          combinedFixed: num(r.y2324_combined_fixed), combinedReceived: num(r.y2324_combined_received), combinedPending: num(r.y2324_combined_pending),
          refund: 0,
        });
      }
      if (r.y2425_tuitionFixed || r.y2425_combined_fixed) {
        yearFees.push({
          academicYear: '2024-25',
          tuitionFixed: num(r.y2425_tuitionFixed), tuitionReceived: num(r.y2425_tuitionReceived), tuitionPending: num(r.y2425_tuitionPending),
          combinedFixed: num(r.y2425_combined_fixed), combinedReceived: num(r.y2425_combined_received), combinedPending: num(r.y2425_combined_pending),
          hostelFixed: 0, hostelReceived: 0, hostelPending: 0,
          messFixed: 0, messReceived: 0, messPending: 0, refund: 0,
        });
      }
      if (r.y2526_tuitionFixed || r.y2526_combined_fixed) {
        yearFees.push({
          academicYear: '2025-26',
          tuitionFixed: num(r.y2526_tuitionFixed), tuitionReceived: num(r.y2526_tuitionReceived), tuitionPending: num(r.y2526_tuitionPending),
          combinedFixed: num(r.y2526_combined_fixed), combinedReceived: num(r.y2526_combined_received), combinedPending: num(r.y2526_combined_pending),
          hostelFixed: 0, hostelReceived: 0, hostelPending: 0,
          messFixed: 0, messReceived: 0, messPending: 0, refund: 0,
        });
      }

      const installments = [];
      for (let n = 1; n <= 7; n++) {
        const dt = r[`inst${n}_date`];
        const amt = num(r[`inst${n}_amount`]);
        if (dt || amt) {
          installments.push({
            installmentNo: n, date: parseDate(dt),
            rate: num(r[`inst${n}_rate`]), amount: amt,
            mode: r[`inst${n}_mode`] || '', retainBy: r[`inst${n}_retainBy`] || '',
          });
        }
      }

      return {
        srNo: r.srNo, session: r.session, yearOfStudy: r.yearOfStudy,
        branch: r.branch, counsellor: r.counsellor, contact: r.contact,
        studentName: r.studentName, admissionType: r.admissionType, sdmId: r.sdmId,
        mode: r.mode, currency: r.currency || 'USD',
        university: 'Mari State University', universityCode: 'MSU',
        status: r.status || 'Studying', remark: r.remark,
        paidInUniv_1stSem: num(r.paidInUniv_1stSem), paidInUniv_2ndSem: num(r.paidInUniv_2ndSem),
        yearFees, installments,
      };
    });

    try {
      const result = await Student.insertMany(batch, { ordered: false });
      totalInserted += result.length;
    } catch (err) {
      if (err.insertedDocs) totalInserted += err.insertedDocs.length;
      errors++;
      console.error(`Batch ${Math.floor(i/50)+1} error: ${err.message?.substring(0,100)}`);
    }
    process.stdout.write(`\rProgress: ${Math.min(i+50, rows.length)}/${rows.length}`);
  }

  console.log(`\n\nInserted: ${totalInserted}, Errors: ${errors}`);

  const finalCount = await Student.countDocuments({ universityCode: 'MSU' });
  console.log(`Final count in DB: ${finalCount}`);

  const byYear = await Student.aggregate([
    { $match: { universityCode: 'MSU' } },
    { $group: { _id: '$yearOfStudy', count: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ]);
  console.log('By year:');
  byYear.forEach(y => console.log(`  ${y._id}: ${y.count}`));

  // Verify TRISHA
  const trisha = await Student.findOne({ studentName: /TRISHA SHEKHAR/i });
  if (trisha) {
    const fee2425 = trisha.yearFees?.find(y => y.academicYear === '2024-25');
    console.log('\nVerify TRISHA 2024-25:', JSON.stringify(fee2425));
  }

  await mongoose.disconnect();
  console.log('Done!');
}

seed().catch(err => { console.error('FATAL:', err.message); process.exit(1); });
