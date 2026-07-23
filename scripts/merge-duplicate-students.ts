/**
 * Merge duplicate students that share the same SDM ID.
 * Keeps the list-scoped record (universityCode MSU / has yearFees),
 * copies richer fee/installment data from siblings, re-points payments, deletes orphans.
 *
 * Usage: npx tsx scripts/merge-duplicate-students.ts --confirm
 */
import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import mongoose from 'mongoose'
import { connectDatabase } from '../server/db.js'
import { Student, Payment } from '../server/models.js'
import { calculateFees, normalizeCurrency, normalizeFixed, normalizeReceived } from '../server/feeCalc.js'

const CONFIRM = process.argv.includes('--confirm')

const listFilter = {
  $or: [
    { universityCode: 'MSU' },
    { 'yearFees.0': { $exists: true } },
  ],
}

function histLen(doc: Record<string, unknown>) {
  const a = (doc.installments as unknown[]) || []
  const b = (doc.paymentHistory as unknown[]) || []
  return Math.max(a.length, b.length)
}

function pickHistory(docs: Array<Record<string, any>>) {
  let best: unknown[] = []
  for (const d of docs) {
    const hist = (d.installments || d.paymentHistory || []) as unknown[]
    if (hist.length > best.length) best = hist
  }
  return best
}

/** Repair rows where USD `amount` was wrongly treated as INR (amountUsd = amount/rate). */
function repairInstallments(history: Array<Record<string, any>>, currency: string) {
  const cur = normalizeCurrency(currency)
  if (cur === 'INR') return history
  return history.map((inst) => {
    const rate = Number(inst.rate || inst.exchangeRate || 85.5) || 85.5
    let amountUsd = Number(inst.amountUsd || 0)
    let inrAmount = Number(inst.inrAmount || 0)
    const amount = Number(inst.amount || 0)

    const looksLikeMisconverted =
      amount > 0 &&
      amountUsd > 0 &&
      amountUsd < amount &&
      Math.abs(amountUsd * rate - amount) < 1.5 &&
      amount < rate * 20 // small "INR" totals that are really USD inputs

    if (looksLikeMisconverted) {
      amountUsd = amount
      inrAmount = Math.round(amountUsd * rate)
    } else if (amountUsd > 0 && (!(inrAmount > 0) || inrAmount < amountUsd)) {
      inrAmount = Math.round(amountUsd * rate)
    }

    return {
      ...inst,
      amount: amountUsd,
      amountUsd,
      inrAmount,
      rate,
      exchangeRate: rate,
    }
  })
}

function scoreKeeper(doc: Record<string, any>) {
  let score = 0
  if (doc.universityCode === 'MSU') score += 100
  if (Array.isArray(doc.yearFees) && doc.yearFees.length > 0) score += 50
  score += histLen(doc) * 10
  score += Number(doc.paidFee || 0) > 0 ? 5 : 0
  return score
}

async function main() {
  await connectDatabase()
  const all = await Student.find({}).lean()
  const bySdm = new Map<string, Array<Record<string, any>>>()
  for (const doc of all) {
    const key = String(doc.sdmId || '').toLowerCase()
    if (!key) continue
    if (!bySdm.has(key)) bySdm.set(key, [])
    bySdm.get(key)!.push(doc)
  }

  const dupGroups = [...bySdm.entries()].filter(([, docs]) => docs.length > 1)
  console.log(`Found ${dupGroups.length} duplicate SDM groups (${all.length} total students)`)

  if (!CONFIRM) {
    console.log('Dry run only. Re-run with --confirm to merge & delete orphans.')
    for (const [sdm, docs] of dupGroups.slice(0, 5)) {
      console.log(sdm, docs.map((d) => ({
        id: String(d._id),
        code: d.universityCode,
        paid: d.paidFee,
        hist: histLen(d),
        score: scoreKeeper(d),
      })))
    }
    process.exit(0)
  }

  const backupDir = path.resolve('server/seed/backups')
  fs.mkdirSync(backupDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = path.join(backupDir, `students-before-merge-${stamp}.json`)
  fs.writeFileSync(backupPath, JSON.stringify(all, null, 2))
  console.log('Backup written:', backupPath)

  let merged = 0
  let deleted = 0

  for (const [sdm, docs] of dupGroups) {
    const ranked = [...docs].sort((a, b) => scoreKeeper(b) - scoreKeeper(a))
    const keeper = ranked[0]
    const orphans = ranked.slice(1)
    const history = repairInstallments(
      pickHistory(docs) as Array<Record<string, any>>,
      normalizeCurrency(keeper.currency || orphans[0]?.currency),
    )

    const currency = normalizeCurrency(keeper.currency || orphans[0]?.currency)
    const fixed = normalizeFixed(keeper.totalFee || orphans.find((d) => d.totalFee)?.totalFee || 0)
    const paidFromHist = history
      .filter((p) => !p.status || p.status === 'success')
      .reduce((sum, p) => {
        if (currency === 'INR') return sum + Number(p.inrAmount || p.amount || 0)
        return sum + Number(p.amountUsd || p.amount || 0)
      }, 0)
    const received = history.length > 0
      ? normalizeReceived(paidFromHist)
      : normalizeReceived(Math.max(...docs.map((d) => Number(d.paidFee || 0))))
    const fees = calculateFees(fixed, received)

    await Student.findByIdAndUpdate(keeper._id, {
      $set: {
        universityCode: keeper.universityCode || 'MSU',
        installments: history,
        paymentHistory: history,
        totalFee: fees.fixed,
        paidFee: fees.received,
        pendingFee: fees.pending,
        currency,
      },
    })

    for (const orphan of orphans) {
      await Payment.updateMany(
        { studentId: orphan._id },
        { $set: { studentId: keeper._id } },
      )
      await Student.findByIdAndDelete(orphan._id)
      deleted += 1
    }
    merged += 1
    console.log(`Merged ${sdm} → kept ${keeper._id} (deleted ${orphans.length}) paid=${fees.received} pending=${fees.pending}`)
  }

  // Also delete non-list orphans that somehow remain without a twin in-list
  const leftover = await Student.find({
    $and: [
      { universityCode: { $ne: 'MSU' } },
      { 'yearFees.0': { $exists: false } },
    ],
  }).lean()
  for (const orphan of leftover) {
    const twin = await Student.findOne({
      ...listFilter,
      sdmId: orphan.sdmId,
      _id: { $ne: orphan._id },
    }).lean()
    if (twin) {
      await Payment.updateMany({ studentId: orphan._id }, { $set: { studentId: twin._id } })
      await Student.findByIdAndDelete(orphan._id)
      deleted += 1
      console.log(`Deleted leftover orphan ${orphan.sdmId} ${orphan._id}`)
    }
  }

  const after = await Student.countDocuments()
  const listed = await Student.countDocuments(listFilter)
  console.log(`Done. mergedGroups=${merged} deleted=${deleted} totalNow=${after} listed=${listed}`)
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
