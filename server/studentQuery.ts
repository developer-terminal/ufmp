import type { FilterQuery } from 'mongoose'
import { formatStudyYearLabel, getAcademicReferenceYear, isAdmissionBatchSession, SESSION_DURATION_YEARS } from './academicYear.js'
import { normalizeToReportingCurrency } from './currencyConversion.js'
import { mongoUsdFactorExpr } from './exchangeRates.js'
import { resolveTuitionReceived } from './feeAddOns.js'
import { mapDbStudentToFrontend } from './studentMapper.js'
import { studentOverdueFeeExpr, universityLookupStage, attachUniversityFieldStage, studentProgramFeeUsdExpr, studentCurrentDueUsdExpr, studentCurrentYearTuitionUsdExpr, studentCurrentYearHostelUsdExpr } from './studentOverdue.js'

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

/** Tver State Medical (TSMU) — isolated from main university aggregates. */
const ISOLATED_UNIVERSITY_CODES = ['TSMU', 'TVSMU', 'TVER'] as const
const ISOLATED_UNIVERSITY_IDS = ['tver-state-medical-university', 'TSMU', 'TVSMU', 'TVER'] as const

function isIsolatedUniversityToken(token: string): boolean {
  const raw = String(token || '').trim()
  if (!raw) return false
  const upper = raw.toUpperCase()
  if ((ISOLATED_UNIVERSITY_CODES as readonly string[]).includes(upper)) return true
  const lower = raw.toLowerCase()
  return (
    lower.includes('tver state medical')
    || lower === 'tver-state-medical-university'
    || (lower.includes('tver') && lower.includes('medical'))
  )
}

function isolatedUniversityClause(): FilterQuery<any> {
  const codeRx = new RegExp(`^(${ISOLATED_UNIVERSITY_CODES.join('|')})$`, 'i')
  return {
    $or: [
      { universityCode: codeRx },
      { universityId: { $in: [...ISOLATED_UNIVERSITY_IDS] } },
      { university: codeRx },
      { university: /tver\s+state\s+medical/i },
      { university: /tver.*medical|medical.*tver/i },
    ],
  }
}

export type StudentListParams = {
  page: number
  limit: number
  q: string
  university: string
  /** Comma-separated university codes/names to exclude from results (e.g. TSMU). */
  excludeUniversity: string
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
    excludeUniversity: String(query.excludeUniversity || '').trim(),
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

function mongoEffectiveYearExpr(academicRefYear: number) {
  return {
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
}

/** 6-year admission batch; billing years like 2026-2027 are mapped from year of study. */
function mongoCanonicalAdmissionSessionExpr(academicRefYear: number, yearExpr: unknown, duration = SESSION_DURATION_YEARS) {
  return {
    $let: {
      vars: {
        year: yearExpr,
        cleaned: {
          $replaceAll: {
            input: {
              $replaceAll: {
                input: { $trim: { input: { $toString: { $ifNull: ['$session', ''] } } } },
                find: '/',
                replacement: '-',
              },
            },
            find: ' ',
            replacement: '',
          },
        },
      },
      in: {
        $let: {
          vars: {
            parts: { $split: ['$$cleaned', '-'] },
          },
          in: {
            $let: {
              vars: {
                start: {
                  $convert: {
                    input: { $arrayElemAt: ['$$parts', 0] },
                    to: 'int',
                    onError: 0,
                    onNull: 0,
                  },
                },
                endRaw: {
                  $convert: {
                    input: { $arrayElemAt: ['$$parts', 1] },
                    to: 'int',
                    onError: 0,
                    onNull: 0,
                  },
                },
              },
              in: {
                $let: {
                  vars: {
                    end: {
                      $cond: [
                        { $and: [{ $gt: ['$$endRaw', 0] }, { $lt: ['$$endRaw', 100] }] },
                        {
                          $add: [
                            { $multiply: [{ $floor: { $divide: ['$$start', 100] } }, 100] },
                            '$$endRaw',
                          ],
                        },
                        '$$endRaw',
                      ],
                    },
                    studyYear: {
                      $min: [
                        6,
                        { $max: [1, { $convert: { input: '$$year', to: 'int', onError: 1, onNull: 1 } }] },
                      ],
                    },
                  },
                  in: {
                    $let: {
                      vars: {
                        span: { $subtract: ['$$end', '$$start'] },
                      },
                      in: {
                        $let: {
                          vars: {
                            batchStart: {
                              $cond: [
                                { $gte: ['$$span', duration - 1] },
                                '$$start',
                                { $subtract: [academicRefYear, { $subtract: ['$$studyYear', 1] }] },
                              ],
                            },
                          },
                          in: {
                            $concat: [
                              { $toString: '$$batchStart' },
                              '-',
                              { $toString: { $add: ['$$batchStart', duration] } },
                            ],
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  }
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
    if (isIsolatedUniversityToken(params.university)) {
      and.push(isolatedUniversityClause())
    } else {
      const rx = new RegExp(`^${escapeRegex(params.university)}$`, 'i')
      and.push({
        $or: [
          { university: rx },
          { universityId: params.university },
          { universityCode: rx },
        ],
      })
    }
  }

  if (params.excludeUniversity) {
    const parts = params.excludeUniversity.split(',').map((p) => p.trim()).filter(Boolean)
    const excludeIsolated = parts.some((part) => isIsolatedUniversityToken(part))
    if (excludeIsolated) {
      and.push({ $nor: [isolatedUniversityClause()] })
    }
    for (const part of parts) {
      if (isIsolatedUniversityToken(part)) continue
      const rx = new RegExp(escapeRegex(part), 'i')
      and.push({
        $nor: [
          { universityCode: new RegExp(`^${escapeRegex(part)}$`, 'i') },
          { universityId: part },
          { university: rx },
        ],
      })
    }
  }

  if (!isAll(params.session)) {
    const academicRefYear = getAcademicReferenceYear()
    and.push({
      $or: [
        { session: params.session },
        { sessionId: params.session },
        {
          $expr: {
            $eq: [
              mongoCanonicalAdmissionSessionExpr(
                academicRefYear,
                mongoEffectiveYearExpr(academicRefYear),
              ),
              params.session,
            ],
          },
        },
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

function sheetMessReceivedExpr() {
  return { $ifNull: ['$messReceived', 0] }
}

function sheetOtacReceivedExpr() {
  return { $ifNull: ['$otacReceived', 0] }
}

function yearFeesTuitionReceivedExpr() {
  return {
    $sum: {
      $map: {
        input: { $ifNull: ['$yearFees', []] },
        as: 'yf',
        in: { $ifNull: ['$$yf.tuitionReceived', 0] },
      },
    },
  }
}

/** Tuition Due column — not Total Due minus Mess/Admin when academicFee is stored. */
function sheetTuitionDueExpr() {
  return {
    $let: {
      vars: {
        academic: { $ifNull: ['$academicFee', 0] },
        remainder: {
          $subtract: [
            { $ifNull: ['$totalFee', 0] },
            {
              $add: [
                addOnDueExpr('$messOptedIn', '$messCharges'),
                addOnDueExpr('$otacOptedIn', '$otac'),
                { $max: [0, { $ifNull: ['$hostelFee', 0] }] },
              ],
            },
          ],
        },
      },
      in: {
        $cond: [
          { $gt: ['$$academic', 0] },
          '$$academic',
          { $max: [0, '$$remainder'] },
        ],
      },
    },
  }
}

/**
 * Received Tuition Fee column.
 * Never Total Received − Mess − Admin (that undercounts when Total Received was tuition-only).
 */
function sheetTuitionReceivedExpr() {
  return {
    $let: {
      vars: {
        hasStored: { $ne: [{ $type: '$tuitionReceived' }, 'missing'] },
        yearSum: yearFeesTuitionReceivedExpr(),
        remainder: {
          $subtract: [
            absFee('$paidFee'),
            { $add: [sheetMessReceivedExpr(), sheetOtacReceivedExpr()] },
          ],
        },
      },
      in: {
        $cond: [
          '$$hasStored',
          { $ifNull: ['$tuitionReceived', 0] },
          {
            $cond: [
              { $ne: ['$$yearSum', 0] },
              '$$yearSum',
              { $max: [0, '$$remainder'] },
            ],
          },
        ],
      },
    },
  }
}

function componentDueExpr() {
  return {
    $add: [
      { $ifNull: ['$_tuitionDue', 0] },
      { $ifNull: ['$_messDue', 0] },
      { $ifNull: ['$_otacDue', 0] },
      { $max: [0, { $ifNull: ['$hostelFee', 0] }] },
    ],
  }
}

function componentReceivedExpr() {
  return {
    $add: [
      { $ifNull: ['$_tuitionPaid', 0] },
      { $ifNull: ['$_messPaid', 0] },
      { $ifNull: ['$_otacPaid', 0] },
    ],
  }
}

/** Sheet Fixed used in Total: only positive dues. Negatives are excluded, not flipped. */
function isPositiveFixedExpr() {
  return { $gt: [{ $ifNull: ['$_componentDue', 0] }, 0] }
}

function addOnDueExpr(optedInField: string, amountField: string) {
  return {
    $cond: [
      {
        $or: [
          { $eq: [{ $ifNull: [optedInField, false] }, true] },
          { $gt: [{ $ifNull: [amountField, 0] }, 0] },
        ],
      },
      { $ifNull: [amountField, 0] },
      0,
    ],
  }
}

function addOnPendingExpr(dueExpr: Record<string, unknown>, receivedExpr: Record<string, unknown>) {
  return {
    $max: [0, { $subtract: [dueExpr, receivedExpr] }],
  }
}

/** Extra only: |Pending| when Pending is negative. Do not add this into Received. */
function excessAmountExpr() {
  return {
    $cond: [
      { $lt: [{ $ifNull: ['$pendingFee', 0] }, 0] },
      { $abs: { $ifNull: ['$pendingFee', 0] } },
      0,
    ],
  }
}

/** Anyone with Received Tuition + Mess + Admin > 0. */
function isSheetPaidExpr() {
  return { $gt: [{ $ifNull: ['$_componentPaid', 0] }, 0] }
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
  const effectiveYearExpr = mongoEffectiveYearExpr(academicRefYear)

  const [currencyRows, groupRows, optionRows] = await Promise.all([
    Student.aggregate([
      { $match: match },
      {
        $addFields: {
          _effectiveYear: effectiveYearExpr,
        },
      },
      universityLookupStage(),
      attachUniversityFieldStage(),
      {
        $addFields: {
          _usdFactor: usdFactorExpr(),
          _messDue: addOnDueExpr('$messOptedIn', '$messCharges'),
          _messPaid: sheetMessReceivedExpr(),
          _otacDue: addOnDueExpr('$otacOptedIn', '$otac'),
          _otacPaid: sheetOtacReceivedExpr(),
          _tuitionDue: sheetTuitionDueExpr(),
          _tuitionPaid: sheetTuitionReceivedExpr(),
          _hostelPaid: 0,
          _overdueFee: studentOverdueFeeExpr(),
          _programFeeUsd: studentProgramFeeUsdExpr(),
          _currentDueUsd: studentCurrentDueUsdExpr(),
          _currentYearTuitionUsd: studentCurrentYearTuitionUsdExpr(),
          _currentYearHostelUsd: studentCurrentYearHostelUsdExpr(),
        },
      },
      {
        $addFields: {
          _messPending: addOnPendingExpr(
            { $ifNull: ['$_messDue', 0] },
            { $ifNull: ['$_messPaid', 0] },
          ),
          _otacPending: addOnPendingExpr(
            { $ifNull: ['$_otacDue', 0] },
            { $ifNull: ['$_otacPaid', 0] },
          ),
          _tuitionPending: addOnPendingExpr(
            { $ifNull: ['$_tuitionDue', 0] },
            { $ifNull: ['$_tuitionPaid', 0] },
          ),
          _componentDue: componentDueExpr(),
          _componentPaid: componentReceivedExpr(),
          _excessAmount: excessAmountExpr(),
        },
      },
      {
        $addFields: {
          _messDueUsd: { $multiply: ['$_messDue', '$_usdFactor'] },
          _messPaidUsd: { $multiply: ['$_messPaid', '$_usdFactor'] },
          _otacDueUsd: { $multiply: ['$_otacDue', '$_usdFactor'] },
          _otacPaidUsd: { $multiply: ['$_otacPaid', '$_usdFactor'] },
          _tuitionDueUsd: { $multiply: ['$_tuitionDue', '$_usdFactor'] },
          _tuitionPaidUsd: { $multiply: ['$_tuitionPaid', '$_usdFactor'] },
        },
      },
      {
        $addFields: {
          _messPendingUsd: {
            $cond: [
              { $gt: ['$pendingFee', 0] },
              { $multiply: ['$_messPending', '$_usdFactor'] },
              0,
            ],
          },
          _otacPendingUsd: {
            $cond: [
              { $gt: ['$pendingFee', 0] },
              { $multiply: ['$_otacPending', '$_usdFactor'] },
              0,
            ],
          },
          _tuitionPendingUsd: {
            $cond: [
              { $gt: ['$pendingFee', 0] },
              { $multiply: ['$_tuitionPending', '$_usdFactor'] },
              0,
            ],
          },
          _componentDueUsd: { $multiply: ['$_componentDue', '$_usdFactor'] },
          _componentPaidUsd: { $multiply: ['$_componentPaid', '$_usdFactor'] },
          _excessAmountUsd: { $multiply: [{ $ifNull: ['$_excessAmount', 0] }, '$_usdFactor'] },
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
          paidAmount: { $sum: { $ifNull: ['$_componentPaidUsd', 0] } },
          excessAmount: { $sum: { $ifNull: ['$_excessAmountUsd', 0] } },
          overdueAmount: { $sum: usdOf('$_overdueFee') },
          programFeeUsd: { $sum: { $ifNull: ['$_programFeeUsd', 0] } },
          billedCount: { $sum: { $cond: [isPositiveFixedExpr(), 1, 0] } },
          fixedAmount: { $sum: { $ifNull: ['$_componentDueUsd', 0] } },
          academicFee: { $sum: { $ifNull: ['$_tuitionDueUsd', 0] } },
          hostelFee: { $sum: { $ifNull: ['$_currentYearHostelUsd', 0] } },
          messFee: { $sum: { $ifNull: ['$_messDueUsd', 0] } },
          otacFee: { $sum: { $ifNull: ['$_otacDueUsd', 0] } },
          paidTuition: { $sum: { $ifNull: ['$_tuitionPaidUsd', 0] } },
          paidHostel: { $sum: 0 },
          paidMess: { $sum: { $ifNull: ['$_messPaidUsd', 0] } },
          paidOtac: { $sum: { $ifNull: ['$_otacPaidUsd', 0] } },
          pendingTuition: { $sum: { $ifNull: ['$_tuitionPendingUsd', 0] } },
          pendingHostel: { $sum: 0 },
          pendingMess: { $sum: { $ifNull: ['$_messPendingUsd', 0] } },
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
          _messDue: addOnDueExpr('$messOptedIn', '$messCharges'),
          _messPaid: sheetMessReceivedExpr(),
          _otacDue: addOnDueExpr('$otacOptedIn', '$otac'),
          _otacPaid: sheetOtacReceivedExpr(),
          _tuitionDue: sheetTuitionDueExpr(),
          _tuitionPaid: sheetTuitionReceivedExpr(),
          _canonicalSession: mongoCanonicalAdmissionSessionExpr(academicRefYear, '$_effectiveYear'),
        },
      },
      {
        $addFields: {
          _messPending: addOnPendingExpr(
            { $ifNull: ['$_messDue', 0] },
            { $ifNull: ['$_messPaid', 0] },
          ),
          _otacPending: addOnPendingExpr(
            { $ifNull: ['$_otacDue', 0] },
            { $ifNull: ['$_otacPaid', 0] },
          ),
          _tuitionPending: addOnPendingExpr(
            { $ifNull: ['$_tuitionDue', 0] },
            { $ifNull: ['$_tuitionPaid', 0] },
          ),
          _componentDue: componentDueExpr(),
          _componentPaid: componentReceivedExpr(),
          _excessAmount: excessAmountExpr(),
        },
      },
      {
        $addFields: {
          _componentDueUsd: { $multiply: [{ $ifNull: ['$_componentDue', 0] }, '$_usdFactor'] },
          _componentPaidUsd: { $multiply: [{ $ifNull: ['$_componentPaid', 0] }, '$_usdFactor'] },
          _excessAmountUsd: { $multiply: [{ $ifNull: ['$_excessAmount', 0] }, '$_usdFactor'] },
        },
      },
      {
        $group: {
          _id: {
            university: { $ifNull: ['$university', 'Unknown'] },
            session: { $ifNull: ['$_canonicalSession', { $ifNull: ['$session', '—'] }] },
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
          collectedAmount: { $sum: { $ifNull: ['$_componentPaidUsd', 0] } },
          excessAmount: { $sum: { $ifNull: ['$_excessAmountUsd', 0] } },
          overdueAmount: { $sum: usdOf('$_overdueFee') },
          billedCount: { $sum: { $cond: [isPositiveFixedExpr(), 1, 0] } },
          fixedAmount: { $sum: { $ifNull: ['$_componentDueUsd', 0] } },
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
    sessions: Array.from(new Set([
      ...(option.sessions || []).filter((name: string) => isAdmissionBatchSession(name)),
      ...bySessionMap.keys(),
    ])).filter(Boolean).sort((a: string, b: string) => b.localeCompare(a)),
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
  const tuitionReceived = resolveTuitionReceived(row)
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
    'Currency', 'Total Due Fee', 'Pending Fee', 'Received Fee',
    'Tuition Due', 'Mess Due', 'Admin Due',
    'Tuition Pending', 'Mess Pending', 'Admin Pending',
    'Tuition Received', 'Mess Received', 'Admin Received',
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
      row.phone, row.email, row.currency, row.totalFee, row.pendingFee, row.paidFee,
      split.tuitionDue, split.messDue, split.otacDue,
      split.tuitionPending, split.messPending, split.otacPending,
      split.tuitionReceived, split.messReceived, split.otacReceived,
      row.paymentStatus,
    ].map(escape).join(','))
  }
  return lines.join('\n')
}
