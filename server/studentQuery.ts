import type { FilterQuery } from 'mongoose'
import { formatStudyYearLabel, getAcademicReferenceYear } from './academicYear.js'
import { normalizeToReportingCurrency } from './currencyConversion.js'
import { mongoUsdFactorExpr } from './exchangeRates.js'
import { mapDbStudentToFrontend } from './studentMapper.js'
import { studentOverdueFeeExpr, universityLookupStage, attachUniversityFieldStage, studentProgramFeeUsdExpr, studentCurrentDueUsdExpr, studentCurrentYearTuitionUsdExpr, studentCurrentYearHostelUsdExpr, studentCurrentYearMessUsdExpr } from './studentOverdue.js'

export const STUDENT_LIST_PROJECTION = [
  '-installments',
  '-paymentHistory',
  '-feeRecords',
  '-yearFees',
  '-father',
  '-mother',
  '-aadhaarNumber',
  '-feeOverrides',
].join(' ')

/** Same as list projection but keeps yearFees for server-side overdue calculation. */
export const STUDENT_LIST_QUERY_PROJECTION = [
  '-installments',
  '-paymentHistory',
  '-feeRecords',
  '-father',
  '-mother',
  '-aadhaarNumber',
  '-feeOverrides',
].join(' ')

export const STUDENT_LIST_WITH_LEDGER_PROJECTION = [
  '-feeRecords',
  '-yearFees',
  '-father',
  '-mother',
  '-aadhaarNumber',
  '-feeOverrides',
].join(' ')

export const STUDENT_LIST_WITH_LEDGER_QUERY_PROJECTION = [
  '-feeRecords',
  '-father',
  '-mother',
  '-aadhaarNumber',
  '-feeOverrides',
].join(' ')

const MAX_PAGE_SIZE = 100
const DEFAULT_PAGE_SIZE = 30
const MAX_EXPORT_ROWS = 20_000

export type StudentListParams = {
  page: number
  limit: number
  q: string
  university: string
  session: string
  year: string
  branch: string
  status: string
  currency: string
  filter: string
  fromDate: string
  toDate: string
  includeLedger: boolean
}

export function parseStudentListParams(query: Record<string, unknown>): StudentListParams {
  const page = Math.max(1, Number(query.page) || 1)
  const rawLimit = Number(query.limit)
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : DEFAULT_PAGE_SIZE))
  return {
    page,
    limit,
    q: String(query.q || query.search || '').trim(),
    university: String(query.university || '').trim(),
    session: String(query.session || '').trim(),
    year: String(query.year || '').trim(),
    branch: String(query.branch || '').trim(),
    status: String(query.status || '').trim(),
    currency: String(query.currency || '').trim().toUpperCase(),
    filter: String(query.filter || '').trim().toLowerCase(),
    fromDate: String(query.fromDate || '').trim(),
    toDate: String(query.toDate || '').trim(),
    includeLedger: ['1', 'true', 'yes'].includes(String(query.includeLedger || '').trim().toLowerCase()),
  }
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function isAll(value: string) {
  return !value || value === 'all'
}

export function buildStudentMatch(params: StudentListParams): FilterQuery<any> {
  const and: FilterQuery<any>[] = []

  if (params.q) {
    // Student search is name + SDM ID only (partial, case-insensitive).
    const q = params.q.trim()
    const sdmBare = q.replace(/^rus-sdm-/i, '')
    const rx = new RegExp(escapeRegex(q), 'i')
    const orClauses: FilterQuery<any>[] = [
      { name: rx },
      { studentName: rx },
      { sdmId: rx },
    ]
    if (sdmBare !== q) {
      orClauses.push({ sdmId: new RegExp(escapeRegex(sdmBare), 'i') })
    } else if (/^[\w-]+$/.test(q)) {
      orClauses.push({ sdmId: new RegExp(escapeRegex(`rus-sdm-${q}`), 'i') })
    }
    and.push({ $or: orClauses })
  }

  if (!isAll(params.university)) {
    const rx = new RegExp(`^${escapeRegex(params.university)}$`, 'i')
    and.push({
      $or: [
        { university: rx },
        { universityId: params.university },
        { universityCode: rx },
      ],
    })
  }

  if (!isAll(params.session)) {
    and.push({
      $or: [
        { session: params.session },
        { sessionId: params.session },
      ],
    })
  }

  if (!isAll(params.year)) {
    const n = Number(String(params.year).match(/\d+/)?.[0] || 0)
    const label = n ? formatStudyYearLabel(n) : params.year
    const yearOr: FilterQuery<any>[] = [
      { course: label },
      { yearOfStudy: label },
    ]
    if (n > 0) {
      yearOr.push({ yearManualOverride: n })
      yearOr.push({ currentYearOfStudy: n })
    }
    and.push({ $or: yearOr })
  }

  if (!isAll(params.branch)) {
    and.push({
      $or: [{ branch: params.branch }, { branchName: params.branch }],
    })
  }

  if (!isAll(params.status)) {
    and.push({ status: params.status })
  }

  if (!isAll(params.currency)) {
    and.push({ currency: new RegExp(`^${escapeRegex(params.currency)}$`, 'i') })
  }

  if (params.filter === 'pending') and.push({ pendingFee: { $gt: 0 } })
  else if (params.filter === 'excess') {
    and.push({ pendingFee: { $lt: 0 } })
  } else if (params.filter === 'paid') {
    and.push({ $expr: { $gt: [{ $abs: { $ifNull: ['$paidFee', 0] } }, 0] } })
  }
  else if (params.filter === 'overdue') and.push({ pendingFee: { $gt: 0 } })
  else if (params.filter === 'rusticated') and.push({ status: 'Rusticated' })
  else if (params.filter === 'passed-out') and.push({ status: 'Passed Out' })
  else if (isAll(params.status)) and.push({ status: { $ne: 'Passed Out' } })

  if (params.fromDate || params.toDate) {
    const dateFilter: Record<string, Date> = {}
    if (params.fromDate) {
      const d = new Date(params.fromDate)
      if (!Number.isNaN(d.getTime())) {
        d.setHours(0, 0, 0, 0)
        dateFilter.$gte = d
      }
    }
    if (params.toDate) {
      const d = new Date(params.toDate)
      if (!Number.isNaN(d.getTime())) {
        d.setHours(23, 59, 59, 999)
        dateFilter.$lte = d
      }
    }
    if (Object.keys(dateFilter).length) and.push({ createdAt: dateFilter })
  }

  return and.length ? { $and: and } : {}
}

function scopedMatch(baseFilter: FilterQuery<any>, extraFilter?: FilterQuery<any>) {
  const parts = [baseFilter, extraFilter].filter((part) => part && Object.keys(part).length > 0)
  if (parts.length === 0) return {}
  if (parts.length === 1) return parts[0]
  return { $and: parts }
}

function combineMatch(baseFilter: FilterQuery<any>, extra: FilterQuery<any>, params: StudentListParams) {
  const parts = [baseFilter, extra, buildStudentMatch(params)].filter((part) => part && Object.keys(part).length > 0)
  if (parts.length === 0) return {}
  if (parts.length === 1) return parts[0]
  return { $and: parts }
}

export async function listStudents(
  Student: any,
  options: {
    baseFilter: FilterQuery<any>
    extraFilter?: FilterQuery<any>
    params: StudentListParams
  },
) {
  const match = combineMatch(options.baseFilter, options.extraFilter || {}, options.params)
  const skip = (options.params.page - 1) * options.params.limit
  const projection = options.params.includeLedger
    ? STUDENT_LIST_WITH_LEDGER_QUERY_PROJECTION
    : STUDENT_LIST_QUERY_PROJECTION
  const [docs, total] = await Promise.all([
    Student.find(match)
      .select(projection)
      .sort({ srNo: 1, createdAt: -1 })
      .skip(skip)
      .limit(options.params.limit)
      .lean(),
    Student.countDocuments(match),
  ])

  return {
    items: docs.map((doc: Record<string, unknown>) => {
      const mapped = mapDbStudentToFrontend(doc)
      const { yearFees: _yearFees, ...rest } = mapped
      return {
        ...rest,
        overdueFee: 0,
      }
    }),
    total,
    page: options.params.page,
    limit: options.params.limit,
  }
}

/** Mongo factor: INR ÷ 98.5, RUB via INR, else 1. Applied before every dashboard $sum. */
function usdFactorExpr() {
  return mongoUsdFactorExpr()
}

function usdOf(field: string) {
  return { $multiply: [{ $ifNull: [field, 0] }, '$_usdFactor'] }
}

function absFee(field: string) {
  return { $abs: { $ifNull: [field, 0] } }
}

/** Sheet Received column — never negative in totals. */
function sheetPaidExpr() {
  return absFee('$paidFee')
}

/** Sheet Fixed used in Total: only positive dues. Negatives are excluded, not flipped. */
function isPositiveFixedExpr() {
  return { $gt: [{ $ifNull: ['$totalFee', 0] }, 0] }
}

function positiveDueExpr() {
  return {
    $cond: [isPositiveFixedExpr(), { $ifNull: ['$totalFee', 0] }, 0],
  }
}

/** Due portion of a payment — used only for tuition/hostel/mess breakdown. */
function appliedPaidExpr() {
  return {
    $min: [sheetPaidExpr(), positiveDueExpr()],
  }
}

/** Extra only: |Pending| when Pending is negative. Do not add this into Paid. */
function excessAmountExpr() {
  return {
    $cond: [
      { $lt: [{ $ifNull: ['$pendingFee', 0] }, 0] },
      { $abs: { $ifNull: ['$pendingFee', 0] } },
      0,
    ],
  }
}

/** Anyone with Received > 0 on the sheet (partial, full, or overpaid). */
function isSheetPaidExpr() {
  return { $gt: [sheetPaidExpr(), 0] }
}

/** Still owes: pending > 0 after Fixed is stored as a positive due. */
function isPendingExpr() {
  return { $gt: [{ $ifNull: ['$pendingFee', 0] }, 0] }
}

function isExcessExpr() {
  return { $lt: [{ $ifNull: ['$pendingFee', 0] }, 0] }
}

export async function studentStats(
  Student: any,
  options: {
    baseFilter: FilterQuery<any>
    extraFilter?: FilterQuery<any>
    params: StudentListParams
  },
) {
  const match = combineMatch(options.baseFilter, options.extraFilter || {}, options.params)

  const optionMatch = scopedMatch(options.baseFilter, options.extraFilter)
  const academicRefYear = getAcademicReferenceYear()

  // Match getEffectiveYearOfStudy(): manual override → enrollment+session auto → session auto → currentYearOfStudy
  const effectiveYearExpr = {
    $let: {
      vars: {
        manual: { $convert: { input: '$yearManualOverride', to: 'int', onError: 0, onNull: 0 } },
        enrollment: { $convert: { input: '$enrollmentYearOfStudy', to: 'int', onError: 0, onNull: 0 } },
        current: { $convert: { input: '$currentYearOfStudy', to: 'int', onError: 0, onNull: 0 } },
        sessionStart: {
          $convert: {
            input: { $substrCP: [{ $ifNull: ['$session', ''] }, 0, 4] },
            to: 'int',
            onError: 0,
            onNull: 0,
          },
        },
      },
      in: {
        $switch: {
          branches: [
            {
              case: { $gt: ['$$manual', 0] },
              then: { $min: [6, { $max: [1, '$$manual'] }] },
            },
            {
              case: { $gt: ['$$enrollment', 0] },
              then: {
                $min: [
                  6,
                  {
                    $max: [
                      1,
                      {
                        $add: [
                          '$$enrollment',
                          { $max: [0, { $subtract: [academicRefYear, '$$sessionStart'] }] },
                        ],
                      },
                    ],
                  },
                ],
              },
            },
            {
              case: { $gt: ['$$sessionStart', 0] },
              then: {
                $min: [
                  6,
                  {
                    $max: [
                      1,
                      {
                        $add: [
                          1,
                          { $max: [0, { $subtract: [academicRefYear, '$$sessionStart'] }] },
                        ],
                      },
                    ],
                  },
                ],
              },
            },
            {
              case: { $gt: ['$$current', 0] },
              then: { $min: [6, { $max: [1, '$$current'] }] },
            },
          ],
          default: 1,
        },
      },
    },
  }

  const [currencyRows, groupRows, optionRows] = await Promise.all([
    Student.aggregate([
      { $match: match },
      {
        $addFields: {
          _effectiveYear: effectiveYearExpr,
          _componentBase: {
            $max: [
              1,
              {
                $ifNull: [
                  '$totalFee',
                  {
                    $add: [
                      { $ifNull: ['$academicFee', 0] },
                      { $ifNull: ['$hostelFee', 0] },
                      { $ifNull: ['$messCharges', 0] },
                      { $ifNull: ['$otac', 0] },
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
      universityLookupStage(),
      attachUniversityFieldStage(),
      {
        $addFields: {
          _usdFactor: usdFactorExpr(),
          _absPaid: sheetPaidExpr(),
          _positiveDue: positiveDueExpr(),
          _excessAmount: excessAmountExpr(),
          _paidTuitionShare: {
            $multiply: [
              appliedPaidExpr(),
              { $divide: [{ $ifNull: ['$academicFee', 0] }, '$_componentBase'] },
            ],
          },
          _paidHostelShare: {
            $multiply: [
              appliedPaidExpr(),
              { $divide: [{ $ifNull: ['$hostelFee', 0] }, '$_componentBase'] },
            ],
          },
          _paidMessShare: {
            $multiply: [
              appliedPaidExpr(),
              { $divide: [{ $ifNull: ['$messCharges', 0] }, '$_componentBase'] },
            ],
          },
          _pendingTuitionShare: {
            $cond: [
              { $gt: ['$pendingFee', 0] },
              {
                $multiply: [
                  '$pendingFee',
                  { $divide: [{ $ifNull: ['$academicFee', 0] }, '$_componentBase'] },
                ],
              },
              0,
            ],
          },
          _pendingHostelShare: {
            $cond: [
              { $gt: ['$pendingFee', 0] },
              {
                $multiply: [
                  '$pendingFee',
                  { $divide: [{ $ifNull: ['$hostelFee', 0] }, '$_componentBase'] },
                ],
              },
              0,
            ],
          },
          _pendingMessShare: {
            $cond: [
              { $gt: ['$pendingFee', 0] },
              {
                $multiply: [
                  '$pendingFee',
                  { $divide: [{ $ifNull: ['$messCharges', 0] }, '$_componentBase'] },
                ],
              },
              0,
            ],
          },
          _otacDue: {
            $cond: [
              {
                $or: [
                  { $eq: [{ $ifNull: ['$otacOptedIn', false] }, true] },
                  { $gt: [{ $ifNull: ['$otac', 0] }, 0] },
                ],
              },
              { $ifNull: ['$otac', 0] },
              0,
            ],
          },
          _otacPaid: { $ifNull: ['$otacReceived', 0] },
          _otacPending: {
            $max: [
              0,
              {
                $subtract: [
                  {
                    $cond: [
                      {
                        $or: [
                          { $eq: [{ $ifNull: ['$otacOptedIn', false] }, true] },
                          { $gt: [{ $ifNull: ['$otac', 0] }, 0] },
                        ],
                      },
                      { $ifNull: ['$otac', 0] },
                      0,
                    ],
                  },
                  { $ifNull: ['$otacReceived', 0] },
                ],
              },
            ],
          },
          _overdueFee: studentOverdueFeeExpr(),
          _programFeeUsd: studentProgramFeeUsdExpr(),
          _currentDueUsd: studentCurrentDueUsdExpr(),
          _currentYearTuitionUsd: studentCurrentYearTuitionUsdExpr(),
          _currentYearHostelUsd: studentCurrentYearHostelUsdExpr(),
          _currentYearMessUsd: studentCurrentYearMessUsdExpr(),
        },
      },
      {
        $addFields: {
          _otacDueUsd: { $multiply: ['$_otacDue', '$_usdFactor'] },
          _otacPaidUsd: { $multiply: ['$_otacPaid', '$_usdFactor'] },
          _otacPendingUsd: {
            $cond: [
              { $gt: ['$pendingFee', 0] },
              { $multiply: ['$_otacPending', '$_usdFactor'] },
              0,
            ],
          },
        },
      },
      {
        $group: {
          _id: {
            $toUpper: { $ifNull: ['$currency', 'USD'] },
          },
          totalStudents: { $sum: 1 },
          rusticatedCount: {
            $sum: {
              $cond: [
                { $eq: [{ $toLower: { $ifNull: ['$status', ''] } }, 'rusticated'] },
                1,
                0,
              ],
            },
          },
          pendingCount: { $sum: { $cond: [isPendingExpr(), 1, 0] } },
          paidCount: { $sum: { $cond: [isSheetPaidExpr(), 1, 0] } },
          excessCount: { $sum: { $cond: [isExcessExpr(), 1, 0] } },
          overdueCount: { $sum: { $cond: [{ $gt: ['$_overdueFee', 0] }, 1, 0] } },
          partialCount: {
            $sum: {
              $cond: [{ $and: [isPendingExpr(), isSheetPaidExpr()] }, 1, 0],
            },
          },
          pendingAmount: {
            $sum: {
              $cond: [isPendingExpr(), { $multiply: [absFee('$pendingFee'), '$_usdFactor'] }, 0],
            },
          },
          paidAmount: { $sum: usdOf('$_absPaid') },
          excessAmount: { $sum: usdOf('$_excessAmount') },
          overdueAmount: { $sum: usdOf('$_overdueFee') },
          programFeeUsd: { $sum: { $ifNull: ['$_programFeeUsd', 0] } },
          billedCount: { $sum: { $cond: [isPositiveFixedExpr(), 1, 0] } },
          fixedAmount: { $sum: usdOf('$_positiveDue') },
          academicFee: { $sum: { $ifNull: ['$_currentYearTuitionUsd', 0] } },
          hostelFee: { $sum: { $ifNull: ['$_currentYearHostelUsd', 0] } },
          messFee: { $sum: { $ifNull: ['$_currentYearMessUsd', 0] } },
          otacFee: { $sum: { $ifNull: ['$_otacDueUsd', 0] } },
          paidTuition: { $sum: usdOf('$_paidTuitionShare') },
          paidHostel: { $sum: usdOf('$_paidHostelShare') },
          paidMess: { $sum: usdOf('$_paidMessShare') },
          paidOtac: { $sum: { $ifNull: ['$_otacPaidUsd', 0] } },
          pendingTuition: { $sum: usdOf('$_pendingTuitionShare') },
          pendingHostel: { $sum: usdOf('$_pendingHostelShare') },
          pendingMess: { $sum: usdOf('$_pendingMessShare') },
          pendingOtac: { $sum: { $ifNull: ['$_otacPendingUsd', 0] } },
        },
      },
    ]),
    Student.aggregate([
      { $match: match },
      { $addFields: { _effectiveYear: effectiveYearExpr } },
      universityLookupStage(),
      attachUniversityFieldStage(),
      {
        $addFields: {
          _usdFactor: usdFactorExpr(),
          _overdueFee: studentOverdueFeeExpr(),
          _absPaid: sheetPaidExpr(),
          _positiveDue: positiveDueExpr(),
          _excessAmount: excessAmountExpr(),
        },
      },
      {
        $group: {
          _id: {
            university: { $ifNull: ['$university', 'Unknown'] },
            session: { $ifNull: ['$session', '—'] },
            year: '$_effectiveYear',
          },
          totalCount: { $sum: 1 },
          pendingCount: { $sum: { $cond: [isPendingExpr(), 1, 0] } },
          paidCount: { $sum: { $cond: [isSheetPaidExpr(), 1, 0] } },
          excessCount: { $sum: { $cond: [isExcessExpr(), 1, 0] } },
          overdueCount: { $sum: { $cond: [{ $gt: ['$_overdueFee', 0] }, 1, 0] } },
          pendingAmount: {
            $sum: {
              $cond: [isPendingExpr(), { $multiply: [absFee('$pendingFee'), '$_usdFactor'] }, 0],
            },
          },
          collectedAmount: { $sum: usdOf('$_absPaid') },
          excessAmount: { $sum: usdOf('$_excessAmount') },
          overdueAmount: { $sum: usdOf('$_overdueFee') },
          billedCount: { $sum: { $cond: [isPositiveFixedExpr(), 1, 0] } },
          fixedAmount: { $sum: usdOf('$_positiveDue') },
        },
      },
      { $sort: { '_id.university': 1, '_id.session': 1, '_id.year': 1 } },
      { $limit: 2000 },
    ]),
    // Use separate bounded distinct() queries instead of an unbounded
    // $group _id:null $addToSet which would pull every matched document
    // into one in-memory group at 100k+ scale.
    Promise.all([
      Student.distinct('university', optionMatch) as Promise<string[]>,
      Student.distinct('session', optionMatch) as Promise<string[]>,
      Student.distinct('branch', optionMatch) as Promise<string[]>,
      Student.distinct('branchName', optionMatch) as Promise<string[]>,
    ]).then(([universities, sessions, branches, branchNames]) => [{
      universities: universities.filter(Boolean),
      sessions: sessions.filter(Boolean),
      branches: [...new Set([...branches, ...branchNames].filter(Boolean))],
    }]),
  ])

  const emptyCurrency = () => ({ USD: 0, INR: 0, RUB: 0 as number })
  const pending = emptyCurrency()
  const paid = emptyCurrency()
  const excess = emptyCurrency()
  const overdue = emptyCurrency()
  const fixed = emptyCurrency()
  const academic = emptyCurrency()
  const hostel = emptyCurrency()
  const mess = emptyCurrency()
  const otac = emptyCurrency()
  const paidTuition = emptyCurrency()
  const paidHostel = emptyCurrency()
  const paidMess = emptyCurrency()
  const paidOtac = emptyCurrency()
  const pendingTuition = emptyCurrency()
  const pendingHostel = emptyCurrency()
  const pendingMess = emptyCurrency()
  const pendingOtac = emptyCurrency()

  let totalStudents = 0
  let rusticatedCount = 0
  let pendingCount = 0
  let paidCount = 0
  let excessCount = 0
  let overdueCount = 0
  let partialCount = 0
  let billedCount = 0
  let programFeeUsd = 0

  for (const row of currencyRows) {
    totalStudents += row.totalStudents || 0
    rusticatedCount += row.rusticatedCount || 0
    pendingCount += row.pendingCount || 0
    paidCount += row.paidCount || 0
    excessCount += row.excessCount || 0
    overdueCount += row.overdueCount || 0
    partialCount += row.partialCount || 0
    billedCount += row.billedCount || 0
    // Amounts are already USD (INR/RUB converted in the aggregation at 98.5).
    pending.USD += row.pendingAmount || 0
    paid.USD += row.paidAmount || 0
    excess.USD += row.excessAmount || 0
    overdue.USD += row.overdueAmount || 0
    programFeeUsd += row.programFeeUsd || 0
    fixed.USD += row.fixedAmount || 0
    academic.USD += row.academicFee || 0
    hostel.USD += row.hostelFee || 0
    mess.USD += row.messFee || 0
    otac.USD += row.otacFee || 0
    paidTuition.USD += row.paidTuition || 0
    paidHostel.USD += row.paidHostel || 0
    paidMess.USD += row.paidMess || 0
    paidOtac.USD += row.paidOtac || 0
    pendingTuition.USD += row.pendingTuition || 0
    pendingHostel.USD += row.pendingHostel || 0
    pendingMess.USD += row.pendingMess || 0
    pendingOtac.USD += row.pendingOtac || 0
  }

  const byUniversitySession = groupRows.map((row: any) => {
    const year = Number(row._id?.year) || 1
    return {
      university: String(row._id?.university || 'Unknown'),
      session: String(row._id?.session || '—'),
      year,
      yearLabel: formatStudyYearLabel(year),
      totalCount: row.totalCount || 0,
      billedCount: row.billedCount || 0,
      pendingCount: row.pendingCount || 0,
      paidCount: row.paidCount || 0,
      excessCount: row.excessCount || 0,
      overdueCount: row.overdueCount || 0,
      pendingAmount: row.pendingAmount || 0,
      collectedAmount: row.collectedAmount || 0,
      excessAmount: row.excessAmount || 0,
      overdueAmount: row.overdueAmount || 0,
      fixedAmount: row.fixedAmount || 0,
    }
  })

  const byUniversityMap = new Map<string, { university: string; totalStudents: number; billedCount: number; pendingCount: number; paidCount: number; excessCount: number; overdueCount: number; pendingAmount: number; collectedAmount: number; excessAmount: number; overdueAmount: number; fixedAmount: number }>()
  const bySessionMap = new Map<string, { session: string; totalStudents: number; collectedAmount: number; pendingAmount: number }>()
  for (const row of byUniversitySession) {
    const uni = byUniversityMap.get(row.university) || {
      university: row.university,
      totalStudents: 0,
      billedCount: 0,
      pendingCount: 0,
      paidCount: 0,
      excessCount: 0,
      overdueCount: 0,
      pendingAmount: 0,
      collectedAmount: 0,
      excessAmount: 0,
      overdueAmount: 0,
      fixedAmount: 0,
    }
    uni.totalStudents += row.totalCount
    uni.billedCount += row.billedCount
    uni.pendingCount += row.pendingCount
    uni.paidCount += row.paidCount
    uni.excessCount += row.excessCount
    uni.overdueCount += row.overdueCount
    uni.pendingAmount += row.pendingAmount
    uni.collectedAmount += row.collectedAmount
    uni.excessAmount += row.excessAmount
    uni.overdueAmount += row.overdueAmount
    uni.fixedAmount += row.fixedAmount
    byUniversityMap.set(row.university, uni)

    const ses = bySessionMap.get(row.session) || {
      session: row.session,
      totalStudents: 0,
      collectedAmount: 0,
      pendingAmount: 0,
    }
    ses.totalStudents += row.totalCount
    ses.collectedAmount += row.collectedAmount
    ses.pendingAmount += row.pendingAmount
    bySessionMap.set(row.session, ses)
  }

  const option = optionRows[0] || { universities: [], sessions: [], branches: [] }

  const normalizedUsd = {
    totalDue: normalizeToReportingCurrency(fixed, 'USD'),
    paid: normalizeToReportingCurrency(paid, 'USD'),
    pendingOutstanding: normalizeToReportingCurrency(pending, 'USD'),
    excess: normalizeToReportingCurrency(excess, 'USD'),
    overdue: normalizeToReportingCurrency(overdue, 'USD'),
  }

  return {
    totalStudents,
    rusticatedCount,
    billedCount,
    pendingCount,
    paidCount,
    excessCount,
    overdueCount,
    partialCount,
    programFeeUsd,
    pending,
    paid,
    excess,
    overdue,
    fixed,
    academic,
    hostel,
    mess,
    otac,
    normalizedUsd,
    feeBreakdown: {
      fixed: { tuition: academic, hostel, mess, otac },
      paid: { tuition: paidTuition, hostel: paidHostel, mess: paidMess, otac: paidOtac },
      pending: { tuition: pendingTuition, hostel: pendingHostel, mess: pendingMess, otac: pendingOtac },
    },
    byUniversity: Array.from(byUniversityMap.values()).sort((a, b) => a.university.localeCompare(b.university)),
    bySession: Array.from(bySessionMap.values()).sort((a, b) => b.session.localeCompare(a.session)),
    byUniversitySession,
    universities: (option.universities || []).filter(Boolean).sort(),
    sessions: (option.sessions || []).filter(Boolean).sort((a: string, b: string) => b.localeCompare(a)),
    branches: (option.branches || []).filter(Boolean).sort(),
  }
}

export async function exportStudentRows(
  Student: any,
  options: {
    baseFilter: FilterQuery<any>
    extraFilter?: FilterQuery<any>
    params: StudentListParams
  },
) {
  const match = combineMatch(options.baseFilter, options.extraFilter || {}, options.params)
  const docs = await Student.find(match)
    .select(STUDENT_LIST_PROJECTION)
    .sort({ srNo: 1, createdAt: -1 })
    .limit(MAX_EXPORT_ROWS)
    .lean()
  return docs.map((doc: Record<string, unknown>) => mapDbStudentToFrontend(doc))
}

function csvFeeSplit(row: Record<string, any>) {
  const messDue = (row.messOptedIn || Number(row.messCharges) > 0) ? Math.round(Number(row.messCharges || 0)) : 0
  const otacDue = (row.otacOptedIn || Number(row.otac) > 0) ? Math.round(Number(row.otac || 0)) : 0
  let tuitionDue = Math.round(Number(row.academicFee || 0))
  const total = Math.round(Number(row.totalFee || 0))
  if (!tuitionDue && total > 0) tuitionDue = Math.max(0, total - messDue - otacDue)
  const messReceived = Math.round(Number(row.messReceived || 0))
  const otacReceived = Math.round(Number(row.otacReceived || 0))
  const tuitionReceived = Math.round(Number(row.paidFee || 0) - messReceived - otacReceived)
  return {
    tuitionDue,
    messDue,
    otacDue,
    tuitionReceived,
    messReceived,
    otacReceived,
    tuitionPending: tuitionDue - tuitionReceived,
    messPending: messDue - messReceived,
    otacPending: otacDue - otacReceived,
  }
}

export function studentsToCsv(rows: Array<Record<string, any>>) {
  const headers = [
    'SDM ID', 'Name', 'University', 'Session', 'Year', 'Branch', 'Phone', 'Email',
    'Currency', 'Total Due Fee', 'Received Fee', 'Pending Fee',
    'Tuition Due', 'Mess Due', 'Admin Due',
    'Tuition Received', 'Mess Received', 'Admin Received',
    'Tuition Pending', 'Mess Pending', 'Admin Pending',
    'Status',
  ]
  const escape = (value: unknown) => {
    const text = String(value ?? '')
    if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`
    return text
  }
  const lines = [headers.join(',')]
  for (const row of rows) {
    const split = csvFeeSplit(row)
    lines.push([
      row.sdmId, row.name, row.university, row.session, row.course, row.branch || row.branchName,
      row.phone, row.email, row.currency, row.totalFee, row.paidFee, row.pendingFee,
      split.tuitionDue, split.messDue, split.otacDue,
      split.tuitionReceived, split.messReceived, split.otacReceived,
      split.tuitionPending, split.messPending, split.otacPending,
      row.paymentStatus,
    ].map(escape).join(','))
  }
  return lines.join('\n')
}
