/**
 * Overdue fee — pending + catalog year fee for year-wise students after 10 August.
 */
import { calculateOverdue, isOneTimePackage } from './feeCalculationService.js'
import type { UniversityYearCatalog } from './feeCalculationService.js'
import { getBillingAcademicYearLabel, hasPassedYearRollover } from './academicYear.js'
import { mongoUsdFactorExpr } from './exchangeRates.js'

export function computeStudentOverdueFee(
  doc: Record<string, unknown>,
  _feeYearLabel?: string,
  university?: UniversityYearCatalog | null,
): number {
  return calculateOverdue(doc, { university })
}

function isOneTimePackageExpr() {
  const lowered = {
    $toLower: {
      $trim: {
        input: {
          $toString: { $ifNull: ['$packageType', { $ifNull: ['$mode', ''] }] },
        },
      },
    },
  }
  return {
    $or: [
      { $regexMatch: { input: lowered, regex: 'one' } },
      { $eq: [lowered, 'package'] },
    ],
  }
}

function catalogYearsExpr() {
  return {
    $let: {
      vars: {
        catalogs: { $ifNull: ['$_uni.feeCatalogs', []] },
        session: { $toString: { $ifNull: ['$session', ''] } },
        legacy: { $ifNull: ['$_uni.years', []] },
      },
      in: {
        $let: {
          vars: {
            matched: {
              $filter: {
                input: '$$catalogs',
                as: 'c',
                cond: { $eq: [{ $toString: { $ifNull: ['$$c.session', ''] } }, '$$session'] },
              },
            },
          },
          in: {
            $let: {
              vars: {
                hit: { $arrayElemAt: ['$$matched', 0] },
                only: { $arrayElemAt: ['$$catalogs', 0] },
              },
              in: {
                $ifNull: [
                  '$$hit.years',
                  {
                    $cond: [
                      { $eq: [{ $size: '$$catalogs' }, 1] },
                      { $ifNull: ['$$only.years', '$$legacy'] },
                      '$$legacy',
                    ],
                  },
                ],
              },
            },
          },
        },
      },
    },
  }
}

function catalogYearFeeExpr() {
  return {
    $let: {
      vars: { row: catalogCurrentYearRowExpr() },
      in: catalogNamedRowUsdExpr(),
    },
  }
}

function catalogCurrentYearRowExpr() {
  return {
    $let: {
      vars: {
        years: catalogYearsExpr(),
        studyYear: {
          $convert: {
            input: { $ifNull: ['$_effectiveYear', 1] },
            to: 'int',
            onError: 1,
            onNull: 1,
          },
        },
      },
      in: {
        $arrayElemAt: [
          {
            $filter: {
              input: { $ifNull: ['$$years', []] },
              as: 'y',
              cond: {
                $eq: [
                  { $convert: { input: '$$y.year', to: 'int', onError: 0, onNull: 0 } },
                  '$$studyYear',
                ],
              },
            },
          },
          0,
        ],
      },
    },
  }
}

function mixedUsdExpr(valueExpr: unknown) {
  return {
    $let: {
      vars: { v: valueExpr },
      in: {
        $cond: [
          { $eq: [{ $type: '$$v' }, 'object'] },
          { $ifNull: ['$$v.usd', 0] },
          { $convert: { input: '$$v', to: 'double', onError: 0, onNull: 0 } },
        ],
      },
    },
  }
}

function catalogNamedRowUsdExpr() {
  return {
    $let: {
      vars: {
        totalUsd: { $ifNull: ['$$row.totalFee.usd', 0] },
        tuitionUsd: mixedUsdExpr('$$row.tuitionFee'),
        messUsd: {
          $cond: [
            { $eq: [{ $type: '$$row.messFee' }, 'number'] },
            { $ifNull: ['$$row.messFee', 0] },
            0,
          ],
        },
        hostelUsd: { $ifNull: ['$$row.hostelFeeUsd', 0] },
      },
      in: {
        $cond: [
          { $gt: ['$$totalUsd', 0] },
          '$$totalUsd',
          { $add: ['$$tuitionUsd', '$$messUsd', '$$hostelUsd'] },
        ],
      },
    },
  }
}

function catalogMatchedExpr() {
  return {
    $let: {
      vars: {
        catalogs: { $ifNull: ['$_uni.feeCatalogs', []] },
        session: { $toString: { $ifNull: ['$session', ''] } },
      },
      in: {
        $let: {
          vars: {
            matched: {
              $filter: {
                input: '$$catalogs',
                as: 'c',
                cond: { $eq: [{ $toString: { $ifNull: ['$$c.session', ''] } }, '$$session'] },
              },
            },
          },
          in: {
            $let: {
              vars: {
                hit: { $arrayElemAt: ['$$matched', 0] },
                only: { $arrayElemAt: ['$$catalogs', 0] },
              },
              in: {
                $ifNull: [
                  '$$hit',
                  { $cond: [{ $eq: [{ $size: '$$catalogs' }, 1] }, '$$only', null] },
                ],
              },
            },
          },
        },
      },
    },
  }
}

function catalogPackageUsdExpr() {
  return {
    $let: {
      vars: { catalog: catalogMatchedExpr() },
      in: {
        $ifNull: [
          '$$catalog.grandTotal.usd',
          { $ifNull: ['$_uni.grandTotal.usd', 0] },
        ],
      },
    },
  }
}

function catalogRowUsdFromThis() {
  return {
    $let: {
      vars: {
        totalUsd: { $ifNull: ['$$this.totalFee.usd', 0] },
        tuition: '$$this.tuitionFee',
        mess: '$$this.messFee',
      },
      in: {
        $cond: [
          { $gt: ['$$totalUsd', 0] },
          '$$totalUsd',
          {
            $add: [
              {
                $cond: [
                  { $eq: [{ $type: '$$tuition' }, 'object'] },
                  { $ifNull: ['$$tuition.usd', 0] },
                  { $convert: { input: '$$tuition', to: 'double', onError: 0, onNull: 0 } },
                ],
              },
              {
                $cond: [
                  { $eq: [{ $type: '$$mess' }, 'number'] },
                  '$$mess',
                  0,
                ],
              },
            ],
          },
        ],
      },
    },
  }
}

function catalogSixYearUsdExpr() {
  return {
    $reduce: {
      input: { $ifNull: [catalogYearsExpr(), []] },
      initialValue: 0,
      in: { $add: ['$$value', catalogRowUsdFromThis()] },
    },
  }
}

function isRusticatedExpr() {
  return { $eq: [{ $toLower: { $ifNull: ['$status', ''] } }, 'rusticated'] }
}

/** Catalog years 1..B when the student is rusticated in year B. */
function catalogYearsThroughUsdExpr() {
  return {
    $reduce: {
      input: {
        $filter: {
          input: { $ifNull: [catalogYearsExpr(), []] },
          as: 'y',
          cond: {
            $lte: [
              { $convert: { input: '$$y.year', to: 'int', onError: 0, onNull: 0 } },
              {
                $convert: {
                  input: { $ifNull: ['$_effectiveYear', 1] },
                  to: 'int',
                  onError: 1,
                  onNull: 1,
                },
              },
            ],
          },
        },
      },
      initialValue: 0,
      in: { $add: ['$$value', catalogRowUsdFromThis()] },
    },
  }
}

function billedUsdExpr() {
  return {
    $multiply: [{ $ifNull: ['$totalFee', 0] }, mongoUsdFactorExpr()],
  }
}

function academicFallbackUsdExpr() {
  return {
    $multiply: [{ $ifNull: ['$academicFee', 0] }, mongoUsdFactorExpr()],
  }
}

function currentYearCatalogUsdExpr() {
  return {
    $let: {
      vars: { row: catalogCurrentYearRowExpr() },
      in: catalogNamedRowUsdExpr(),
    },
  }
}

function currentYearPartsExpr() {
  return {
    $let: {
      vars: { row: catalogCurrentYearRowExpr() },
      in: {
        $let: {
          vars: {
            tuitionUsd: mixedUsdExpr('$$row.tuitionFee'),
            hostelUsd: { $ifNull: ['$$row.hostelFeeUsd', 0] },
            messUsd: {
              $cond: [
                { $eq: [{ $type: '$$row.messFee' }, 'number'] },
                { $ifNull: ['$$row.messFee', 0] },
                0,
              ],
            },
            totalUsd: catalogNamedRowUsdExpr(),
          },
          in: {
            $let: {
              vars: {
                parts: { $add: ['$$tuitionUsd', '$$hostelUsd', '$$messUsd'] },
              },
              in: {
                tuition: {
                  $cond: [{ $gt: ['$$parts', 0] }, '$$tuitionUsd', '$$totalUsd'],
                },
                hostel: {
                  $cond: [{ $gt: ['$$parts', 0] }, '$$hostelUsd', 0],
                },
                mess: {
                  $cond: [{ $gt: ['$$parts', 0] }, '$$messUsd', 0],
                },
              },
            },
          },
        },
      },
    },
  }
}

/**
 * Year-wise → this year's catalog fee × 6.
 * One-time package → catalog package USD (unchanged).
 * Rusticated in year B → catalog years 1..B only.
 */
export function studentProgramFeeUsdExpr() {
  return {
    $let: {
      vars: {
        packageUsd: catalogPackageUsdExpr(),
        currentYearUsd: currentYearCatalogUsdExpr(),
        throughUsd: catalogYearsThroughUsdExpr(),
        billedUsd: billedUsdExpr(),
        rusticated: isRusticatedExpr(),
      },
      in: {
        $cond: [
          '$$rusticated',
          { $cond: [{ $gt: ['$$throughUsd', 0] }, '$$throughUsd', '$$billedUsd'] },
          {
            $cond: [
              isOneTimePackageExpr(),
              { $cond: [{ $gt: ['$$packageUsd', 0] }, '$$packageUsd', '$$billedUsd'] },
              {
                $cond: [
                  { $gt: ['$$currentYearUsd', 0] },
                  { $multiply: ['$$currentYearUsd', 6] },
                  '$$billedUsd',
                ],
              },
            ],
          },
        ],
      },
    },
  }
}

/**
 * Current Year Due = catalog fee for the student's current study year only.
 * When no catalog year exists, convert the student's billed totalFee (INR/RUB → USD).
 */
export function studentCurrentDueUsdExpr() {
  return {
    $let: {
      vars: {
        currentYearUsd: currentYearCatalogUsdExpr(),
        fallbackUsd: billedUsdExpr(),
      },
      in: {
        $cond: [{ $gt: ['$$currentYearUsd', 0] }, '$$currentYearUsd', '$$fallbackUsd'],
      },
    },
  }
}

export function studentCurrentYearTuitionUsdExpr() {
  return {
    $let: {
      vars: { parts: currentYearPartsExpr(), fallback: academicFallbackUsdExpr() },
      in: {
        $cond: [
          { $gt: [{ $ifNull: ['$$parts.tuition', 0] }, 0] },
          '$$parts.tuition',
          '$$fallback',
        ],
      },
    },
  }
}

export function studentCurrentYearHostelUsdExpr() {
  return {
    $let: {
      vars: { parts: currentYearPartsExpr() },
      in: { $ifNull: ['$$parts.hostel', 0] },
    },
  }
}

export function studentCurrentYearMessUsdExpr() {
  return {
    $let: {
      vars: { parts: currentYearPartsExpr() },
      in: { $ifNull: ['$$parts.mess', 0] },
    },
  }
}

function hasBillingYearExpr(billingYear: string) {
  return {
    $gt: [
      {
        $size: {
          $filter: {
            input: { $ifNull: ['$yearFees', []] },
            as: 'yf',
            cond: { $eq: [{ $toString: { $ifNull: ['$$yf.academicYear', ''] } }, billingYear] },
          },
        },
      },
      0,
    ],
  }
}

/** Join university fee catalogs so dashboard overdue can use this year's published fee. */
export function universityLookupStage() {
  return {
    $lookup: {
      from: 'universities',
      let: {
        code: { $toUpper: { $ifNull: ['$universityCode', ''] } },
        nameLower: { $toLower: { $ifNull: ['$university', ''] } },
      },
      pipeline: [
        {
          $match: {
            $expr: {
              $or: [
                {
                  $and: [
                    { $ne: ['$$code', ''] },
                    { $eq: [{ $toUpper: { $ifNull: ['$code', ''] } }, '$$code'] },
                  ],
                },
                {
                  $and: [
                    { $in: ['$$code', ['OSMU', 'ORSMU']] },
                    { $in: [{ $toUpper: { $ifNull: ['$code', ''] } }, ['OSMU', 'ORSMU']] },
                  ],
                },
                {
                  $and: [
                    { $in: ['$$code', ['MSU', 'MARSU']] },
                    { $in: [{ $toUpper: { $ifNull: ['$code', ''] } }, ['MSU', 'MARSU']] },
                  ],
                },
                {
                  $and: [
                    { $ne: ['$$nameLower', ''] },
                    { $eq: [{ $toLower: { $ifNull: ['$name', ''] } }, '$$nameLower'] },
                  ],
                },
              ],
            },
          },
        },
        { $limit: 1 },
        { $project: { code: 1, name: 1, years: 1, feeCatalogs: 1, grandTotal: 1 } },
      ],
      as: '_uniDocs',
    },
  }
}

export function attachUniversityFieldStage() {
  return { $addFields: { _uni: { $arrayElemAt: ['$_uniDocs', 0] } } }
}

/**
 * Year-wise upcoming fee after 10 August = published fee for the student's
 * current study year (e.g. 13 fourth-year ORSMU students × $6,000).
 */
export function upcomingYearFeeExpr(asOf: Date = new Date()) {
  const storedUpcoming = { $max: [{ $ifNull: ['$overdueFee', 0] }, 0] }
  if (!hasPassedYearRollover(asOf)) {
    return { $cond: [isOneTimePackageExpr(), 0, storedUpcoming] }
  }
  const billingYear = getBillingAcademicYearLabel(asOf)
  return {
    $cond: [
      isOneTimePackageExpr(),
      0,
      {
        $cond: [
          { $lte: [{ $ifNull: ['$_effectiveYear', 1] }, 1] },
          0,
          {
            $cond: [
              hasBillingYearExpr(billingYear),
              0,
              {
                $let: {
                  vars: { catalogFee: catalogYearFeeExpr() },
                  in: {
                    $cond: [
                      { $gt: ['$$catalogFee', 0] },
                      '$$catalogFee',
                      storedUpcoming,
                    ],
                  },
                },
              },
            ],
          },
        ],
      },
    ],
  }
}

/**
 * After 10 August: pending outstanding + upcoming catalog year fee (year-wise).
 * One-time packages: pending only.
 */
export function studentOverdueFeeExpr(asOf: Date = new Date()) {
  const upcoming = upcomingYearFeeExpr(asOf)
  if (!hasPassedYearRollover(asOf)) return upcoming
  return {
    $add: [
      { $max: [{ $ifNull: ['$pendingFee', 0] }, 0] },
      upcoming,
    ],
  }
}

export { isOneTimePackage }
