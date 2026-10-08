import type { University, UniversityYearFee } from '@/types'

/** Admission / catalog session for the published fee sheet. */
export const UNIVERSITY_FEE_SESSION = '2026-2032'

/** All 6-year MBBS admission batches currently used in UFMP. */
export const FEE_CATALOG_SESSIONS = [
  '2021-2027',
  '2022-2028',
  '2023-2029',
  '2024-2030',
  '2025-2031',
  '2026-2032',
] as const

/** Sessions before 2026-2032 (ORSMU: $6,000 / year · package $23,000; 2021 same as 2022). */
export const ORSMU_PREVIOUS_SESSIONS = [
  '2021-2027',
  '2022-2028',
  '2023-2029',
  '2024-2030',
  '2025-2031',
] as const

/** PSMU older batches: $5,500 tuition, $23,000 package. 1st-year mess differs by intake. */
export const PSMU_PREVIOUS_SESSIONS = [
  { session: '2021-2027', firstYearMessUsd: 1200 },
  { session: '2022-2028', firstYearMessUsd: 1200 },
  { session: '2023-2029', firstYearMessUsd: 1500 },
  { session: '2024-2030', firstYearMessUsd: 1500 },
  { session: '2025-2031', firstYearMessUsd: 1500 },
] as const

/** MARSU older batches: $5,000 tuition. Package and 1st-year mess differ by intake. */
export const MARSU_PREVIOUS_SESSIONS = [
  { session: '2021-2027', firstYearMessUsd: 1200, packageUsd: 21500 },
  { session: '2022-2028', firstYearMessUsd: 1200, packageUsd: 21500 },
  { session: '2023-2029', firstYearMessUsd: 1500, packageUsd: 23000 },
  { session: '2024-2030', firstYearMessUsd: 1500, packageUsd: 23000 },
  { session: '2025-2031', firstYearMessUsd: 1500, packageUsd: 23000 },
] as const

/** PSU older batches. 2023–2024 package is ₹12,00,000 → $12,183. 2025 has no package. */
export const PSU_PREVIOUS_SESSIONS = [
  { session: '2023-2029', tuitionUsd: 3500, firstYearMessUsd: 1500, packageUsd: 12183 },
  { session: '2024-2030', tuitionUsd: 3500, firstYearMessUsd: 1500, packageUsd: 12183 },
  { session: '2025-2031', tuitionUsd: 4000, firstYearMessUsd: 1500, packageUsd: 0 },
] as const

/**
 * Tver (TSMU) is the only university whose tuition changes every intake.
 * 2026-2032 stays on the published USD sheet. Later years marked not decided.
 */
export const TSMU_PREVIOUS_SESSIONS = [
  {
    session: '2024-2030',
    packageRub: 0,
    years: [
      { year: 1, usd: 5040 },
      { year: 2, rub: 395750 },
      { year: 3, rub: 380380 },
    ],
  },
  {
    session: '2025-2031',
    packageRub: 560000,
    years: [
      { year: 1, rub: 447200 },
    ],
  },
] as const

/**
 * LAU (Lincoln American University, Guyana) fee sheet by intake year.
 * 2024–2026: package $45,000 · Y1 $13,000 · Y2–Y6 $8,000
 * 2021–2023: package $35,000 · Y1 $11,000 · Y2–Y6 $6,000
 */
export const LAU_FEE_SESSIONS = [
  { session: '2021-2027', packageUsd: 35000, firstYearUsd: 11000, laterYearUsd: 6000 },
  { session: '2022-2028', packageUsd: 35000, firstYearUsd: 11000, laterYearUsd: 6000 },
  { session: '2023-2029', packageUsd: 35000, firstYearUsd: 11000, laterYearUsd: 6000 },
  { session: '2024-2030', packageUsd: 45000, firstYearUsd: 13000, laterYearUsd: 8000 },
  { session: '2025-2031', packageUsd: 45000, firstYearUsd: 13000, laterYearUsd: 8000 },
  { session: '2026-2032', packageUsd: 45000, firstYearUsd: 13000, laterYearUsd: 8000 },
] as const

const INCLUDED = 'Included in tuition fee'

/** Same tuition every year (e.g. $6,500 × 6). */
function flatUsdYears(yearlyUsd: number): UniversityYearFee[] {
  return Array.from({ length: 6 }, (_, index) => ({
    year: index + 1,
    tuitionFee: yearlyUsd,
    hostelFee: INCLUDED,
    medicalInsurance: INCLUDED,
    otherChargesRub: 0,
    messFee: index === 0 ? 1500 : 'Optional',
    adminCharge: index === 0 ? 1500 : 0,
    totalFee: { usd: yearlyUsd },
  }))
}

/** Year 1 differs; years 2–6 share the same amount. */
function firstThenUsdYears(firstYearUsd: number, laterYearUsd: number): UniversityYearFee[] {
  return Array.from({ length: 6 }, (_, index) => {
    const amount = index === 0 ? firstYearUsd : laterYearUsd
    return {
      year: index + 1,
      tuitionFee: amount,
      hostelFee: INCLUDED,
      medicalInsurance: INCLUDED,
      otherChargesRub: 0,
      messFee: index === 0 ? 1500 : 'Optional',
      adminCharge: index === 0 ? 1500 : 0,
      totalFee: { usd: amount },
    }
  })
}

function usdFeeCatalog(
  session: string,
  yearlyUsd: number,
  packageUsd: number,
  yearlyPathTotalUsd: number,
) {
  return {
    session,
    currencyNote: `Tuition in USD · Session ${session}`,
    grandTotal: { usd: packageUsd },
    years: flatUsdYears(yearlyUsd),
    notes: [
      `Yearly path (6 yrs): $${yearlyPathTotalUsd.toLocaleString('en-US')} · Package (6 yrs): $${packageUsd.toLocaleString('en-US')}`,
    ],
  }
}

const russiaUniversity = (
  id: string,
  code: string,
  name: string,
  options: {
    years: UniversityYearFee[]
    /** Package fee for complete 6 years. Omit when package is not offered. */
    packageUsd?: number
    yearlyPathTotalUsd: number
    currencyNote?: string
    notes?: string[]
    /** When set, the same fee sheet is published for each admission session. */
    catalogSessions?: readonly string[]
  },
): University => {
  const notes = [
    ...(options.packageUsd != null
      ? [
          `Yearly path (6 yrs): $${options.yearlyPathTotalUsd.toLocaleString('en-US')} · Package (6 yrs): $${options.packageUsd.toLocaleString('en-US')}`,
        ]
      : [
          `Yearly path (6 yrs): $${options.yearlyPathTotalUsd.toLocaleString('en-US')} · Package: Not Applicable`,
        ]),
    ...(options.notes || []),
  ]
  const catalogSessions = options.catalogSessions?.length
    ? [...options.catalogSessions]
    : [UNIVERSITY_FEE_SESSION]
  const feeCatalogs = catalogSessions.map((session) => ({
    session,
    currencyNote: options.currencyNote
      ? options.currencyNote.replace(/Session \d{4}-\d{4}/, `Session ${session}`)
      : `Tuition in USD · Session ${session}`,
    grandTotal: options.packageUsd != null ? { usd: options.packageUsd } : {},
    years: options.years,
    notes,
  }))
  const catalog = feeCatalogs.find((row) => row.session === UNIVERSITY_FEE_SESSION) || feeCatalogs[0]
  return {
    id,
    code,
    name,
    location: 'Russia',
    studentsCount: 0,
    status: 'active',
    session: catalog.session,
    currencyNote: catalog.currencyNote,
    grandTotal: catalog.grandTotal,
    years: catalog.years,
    notes: catalog.notes,
    feeCatalogs,
  }
}

/** Keep 2026-2032 ORSMU at $6,500 / $29,000; attach $6,000 / $23,000 for earlier sessions. */
function withOrsmuPreviousSessionFees(university: University): University {
  const previous = ORSMU_PREVIOUS_SESSIONS.map((session) => usdFeeCatalog(session, 6000, 23000, 36000))
  const current = (university.feeCatalogs || []).filter((row) => row.session === UNIVERSITY_FEE_SESSION)
  return {
    ...university,
    feeCatalogs: [...previous, ...current],
  }
}

function psmuYearFees(firstYearMessUsd: number): UniversityYearFee[] {
  const tuition = 5500
  return Array.from({ length: 6 }, (_, index) => {
    const mess = index === 0 ? firstYearMessUsd : 0
    return {
      year: index + 1,
      tuitionFee: tuition,
      hostelFeeUsd: 0,
      hostelFeeRub: 0,
      medicalInsurance: INCLUDED,
      otherChargesRub: 0,
      messFee: mess,
      messFeeUsd: mess,
      adminCharge: 0,
      totalFee: { usd: tuition + mess },
    }
  })
}

function psmuPreviousCatalog(session: string, firstYearMessUsd: number) {
  const yearlyPath = 5500 * 6 + firstYearMessUsd
  return {
    session,
    currencyNote: `Tuition in USD · Session ${session}`,
    grandTotal: { usd: 23000 },
    years: psmuYearFees(firstYearMessUsd),
    notes: [
      `Yearly path (6 yrs): $${yearlyPath.toLocaleString('en-US')} · Package (6 yrs): $23,000`,
      `Tuition $5,500 per year. 1st year mess $${firstYearMessUsd.toLocaleString('en-US')}. Hostel $0.`,
    ],
  }
}

/** Keep 2026-2032 PSMU at $6,500 / $29,000; attach older-session sheets from the Perm fee table. */
function withPsmuPreviousSessionFees(university: University): University {
  const previous = PSMU_PREVIOUS_SESSIONS.map((row) => psmuPreviousCatalog(row.session, row.firstYearMessUsd))
  const current = (university.feeCatalogs || []).filter((row) => row.session === UNIVERSITY_FEE_SESSION)
  return {
    ...university,
    feeCatalogs: [...previous, ...current],
  }
}

function marsuYearFees(firstYearMessUsd: number): UniversityYearFee[] {
  const tuition = 5000
  return Array.from({ length: 6 }, (_, index) => {
    const mess = index === 0 ? firstYearMessUsd : 0
    return {
      year: index + 1,
      tuitionFee: tuition,
      hostelFeeUsd: 0,
      hostelFeeRub: 0,
      medicalInsurance: INCLUDED,
      otherChargesRub: 0,
      messFee: mess,
      messFeeUsd: mess,
      adminCharge: 0,
      totalFee: { usd: tuition + mess },
    }
  })
}

function marsuPreviousCatalog(session: string, firstYearMessUsd: number, packageUsd: number) {
  const yearlyPath = 5000 * 6 + firstYearMessUsd
  return {
    session,
    currencyNote: `Tuition in USD · Session ${session}`,
    grandTotal: { usd: packageUsd },
    years: marsuYearFees(firstYearMessUsd),
    notes: [
      `Yearly path (6 yrs): $${yearlyPath.toLocaleString('en-US')} · Package (6 yrs): $${packageUsd.toLocaleString('en-US')}`,
      `Tuition $5,000 per year. 1st year mess $${firstYearMessUsd.toLocaleString('en-US')}. Hostel $0.`,
    ],
  }
}

/** Keep 2026-2032 MARSU at $6,500 / $5,500 (no package); attach older-session sheets from the Mari fee table. */
function withMarsuPreviousSessionFees(university: University): University {
  const previous = MARSU_PREVIOUS_SESSIONS.map((row) =>
    marsuPreviousCatalog(row.session, row.firstYearMessUsd, row.packageUsd),
  )
  const current = (university.feeCatalogs || []).filter((row) => row.session === UNIVERSITY_FEE_SESSION)
  return {
    ...university,
    feeCatalogs: [...previous, ...current],
  }
}

function psuYearFees(tuitionUsd: number, firstYearMessUsd: number): UniversityYearFee[] {
  return Array.from({ length: 6 }, (_, index) => {
    const mess = index === 0 ? firstYearMessUsd : 0
    return {
      year: index + 1,
      tuitionFee: tuitionUsd,
      hostelFeeUsd: 0,
      hostelFeeRub: 0,
      medicalInsurance: INCLUDED,
      otherChargesRub: 0,
      messFee: mess,
      messFeeUsd: mess,
      adminCharge: 0,
      totalFee: { usd: tuitionUsd + mess },
    }
  })
}

function psuPreviousCatalog(session: string, tuitionUsd: number, firstYearMessUsd: number, packageUsd: number) {
  const yearlyPath = tuitionUsd * 6 + firstYearMessUsd
  const hasPackage = packageUsd > 0
  const packageNote = hasPackage
    ? `Package (6 yrs): $${packageUsd.toLocaleString('en-US')} (₹12,00,000 converted to USD)`
    : 'Package: Not Applicable'
  return {
    session,
    currencyNote: `Tuition in USD · Session ${session}`,
    grandTotal: hasPackage ? { usd: packageUsd } : {},
    years: psuYearFees(tuitionUsd, firstYearMessUsd),
    notes: [
      `Yearly path (6 yrs): $${yearlyPath.toLocaleString('en-US')} · ${packageNote}`,
      `Tuition $${tuitionUsd.toLocaleString('en-US')} per year. 1st year mess $${firstYearMessUsd.toLocaleString('en-US')}. Hostel $0.`,
    ],
  }
}

/** Keep 2026-2032 PSU at $4,500 / $20,000; attach older-session sheets from the Pskov fee table. */
function withPsuPreviousSessionFees(university: University): University {
  const previous = PSU_PREVIOUS_SESSIONS.map((row) =>
    psuPreviousCatalog(row.session, row.tuitionUsd, row.firstYearMessUsd, row.packageUsd),
  )
  const current = (university.feeCatalogs || []).filter((row) => row.session === UNIVERSITY_FEE_SESSION)
  return {
    ...university,
    feeCatalogs: [...previous, ...current],
  }
}

function tsmuYearRow(year: number, amount?: { usd?: number; rub?: number }): UniversityYearFee {
  if (!amount || (amount.usd == null && amount.rub == null)) {
    return {
      year,
      otherChargesRub: 0,
      messFee: 0,
      adminCharge: 0,
      totalFee: {},
    }
  }
  const tuitionFee =
    amount.usd != null && amount.rub != null
      ? { usd: amount.usd, rub: amount.rub }
      : amount.usd != null
        ? amount.usd
        : { rub: amount.rub }
  return {
    year,
    tuitionFee,
    tuitionFeeRub: amount.rub,
    otherChargesRub: 0,
    messFee: 0,
    adminCharge: 0,
    totalFee: {
      ...(amount.usd != null ? { usd: amount.usd } : {}),
      ...(amount.rub != null ? { rub: amount.rub } : {}),
    },
  }
}

function tsmuSessionCatalog(
  session: string,
  packageRub: number,
  decidedYears: ReadonlyArray<{ year: number; usd?: number; rub?: number }>,
) {
  const byYear = new Map(decidedYears.map((row) => [row.year, row]))
  const years = Array.from({ length: 6 }, (_, index) => {
    const year = index + 1
    const hit = byYear.get(year)
    return tsmuYearRow(year, hit ? { usd: hit.usd, rub: hit.rub } : undefined)
  })
  const published = decidedYears
    .map((row) => {
      if (row.usd != null) return `Y${row.year} $${row.usd.toLocaleString('en-US')}`
      if (row.rub != null) return `Y${row.year} ₽${row.rub.toLocaleString('en-US')}`
      return ''
    })
    .filter(Boolean)
  const undecided = years.map((row) => row.year).filter((year) => !byYear.has(year))
  const hasPackage = packageRub > 0
  return {
    session,
    currencyNote: hasPackage
      ? `Tuition in RUB · Session ${session}`
      : `Tuition mixed USD / RUB · Session ${session}`,
    grandTotal: hasPackage ? { rub: packageRub } : {},
    years,
    notes: [
      hasPackage
        ? `Package (6 yrs): ₽${packageRub.toLocaleString('en-US')}`
        : 'Package: Not Applicable',
      published.length ? `Published so far: ${published.join(' · ')}.` : '',
      undecided.length ? `${undecided.join(', ')} year fees not decided yet.` : '',
    ].filter(Boolean),
  }
}

/** Keep 2026-2032 TSMU USD sheet; attach 2024 / 2025 intake sheets from the Tver table. */
function withTsmuPreviousSessionFees(university: University): University {
  const previous = TSMU_PREVIOUS_SESSIONS.map((row) =>
    tsmuSessionCatalog(row.session, row.packageRub, row.years),
  )
  const current = (university.feeCatalogs || []).filter((row) => row.session === UNIVERSITY_FEE_SESSION)
  return {
    ...university,
    feeCatalogs: [...previous, ...current],
  }
}

function lauYearFees(firstYearUsd: number, laterYearUsd: number): UniversityYearFee[] {
  return Array.from({ length: 6 }, (_, index) => {
    const amount = index === 0 ? firstYearUsd : laterYearUsd
    return {
      year: index + 1,
      tuitionFee: amount,
      hostelFee: 'Approx $3,600 / yr',
      medicalInsurance: 'Included in program',
      otherChargesRub: 0,
      messFee: 'Approx $125 / mo ($1,500 / yr)',
      adminCharge: 0,
      totalFee: { usd: amount },
    }
  })
}

function lauFeeCatalog(
  session: string,
  row: { packageUsd: number; firstYearUsd: number; laterYearUsd: number },
) {
  const yearlyPath = row.firstYearUsd + row.laterYearUsd * 5
  return {
    session,
    currencyNote: `Tuition and fees strictly in USD · Session ${session}`,
    grandTotal: { usd: row.packageUsd },
    years: lauYearFees(row.firstYearUsd, row.laterYearUsd),
    notes: [
      `Yearly path (6 yrs): $${yearlyPath.toLocaleString('en-US')} · Package: $${row.packageUsd.toLocaleString('en-US')}`,
      `Y1 $${row.firstYearUsd.toLocaleString('en-US')} · Y2–Y6 $${row.laterYearUsd.toLocaleString('en-US')} each.`,
    ],
  }
}

/**
 * Fee sheet for session 2026-2032.
 * Package Total = optional one-time package; Year-wise = per-year tuition × course years.
 */
const initialDetailedUniversities: University[] = [
  russiaUniversity('kalmyk-state-university', 'KSU', 'Kalmyk State University', {
    years: firstThenUsdYears(5000, 3500),
    yearlyPathTotalUsd: 22500, // 5000 + 3500×5
    packageUsd: 18000,
  }),
  withMarsuPreviousSessionFees(
    russiaUniversity('mari-state-university', 'MARSU', 'Mari State University', {
      years: firstThenUsdYears(6500, 5500),
      yearlyPathTotalUsd: 34000, // 6500 + 5500×5 — session 2026-2032 unchanged
      currencyNote: 'Tuition in USD · Session 2026-2032 (ref. RUB 1.8 | USD 98.5)',
    }),
  ),
  withOrsmuPreviousSessionFees(
    russiaUniversity('orenburg-state-medical-university', 'ORSMU', 'Orenburg State Medical University', {
      years: flatUsdYears(6500),
      yearlyPathTotalUsd: 39000, // 6500 × 6 — session 2026-2032 unchanged
      packageUsd: 29000,
    }),
  ),
  withPsmuPreviousSessionFees(
    russiaUniversity('perm-state-medical-university', 'PSMU', 'Perm State Medical University', {
      years: flatUsdYears(6500),
      yearlyPathTotalUsd: 39000, // 6500 × 6 — session 2026-2032 unchanged
      packageUsd: 29000,
    }),
  ),
  withPsuPreviousSessionFees(
    russiaUniversity('pskov-state-university', 'PSU', 'Pskov State University', {
      years: flatUsdYears(4500),
      yearlyPathTotalUsd: 27000, // 4500 × 6 — session 2026-2032 unchanged
      packageUsd: 20000,
    }),
  ),
  russiaUniversity('tambov-state-university', 'TSU', 'Tambov State University', {
    years: firstThenUsdYears(9175, 7675),
    yearlyPathTotalUsd: 47550, // 9175 + 7675×5
  }),
  russiaUniversity('tula-state-university', 'TULASU', 'Tula State University', {
    years: firstThenUsdYears(8286, 7364),
    yearlyPathTotalUsd: 45106, // 8286 + 7364×5
  }),
  withTsmuPreviousSessionFees(
    russiaUniversity('tver-state-medical-university', 'TSMU', 'Tver State Medical University', {
      years: firstThenUsdYears(12521, 8992),
      yearlyPathTotalUsd: 57481, // 12521 + 8992×5 — session 2026-2032; RUB sheet pending
      currencyNote: 'Tuition in RUB · INR payments × 1.5 → RUB (₹250 = ₽375) · Session 2026-2032',
    }),
  ),
  (() => {
    const lauNotes = [
      'Program: MD (Physician) - Equivalent to MBBS in India. Location: Georgetown, Guyana.',
      'Clinical Rotations Fee: $100 USD / week (Duration: 88 weeks total).',
      'USMLE Electives (Optional): $350 USD / week based upon individual choice.',
      'Other Expenses: Air Tickets as per actuals | Food: Approx $125 USD/mo | Accommodation: Approx $3,600 USD/yr.',
      'Eligibility: NEET Qualified | Minimum 50% aggregate (Gen) / 40% (Reserved) in PCB (CBSE/ICSE) | Minimum Age 17 by Dec 31.',
    ]
    const feeCatalogs = LAU_FEE_SESSIONS.map((row) => lauFeeCatalog(row.session, row))
    const catalog = feeCatalogs.find((row) => row.session === UNIVERSITY_FEE_SESSION) || feeCatalogs[feeCatalogs.length - 1]
    return {
      id: 'lincoln-american-university',
      code: 'LAU',
      name: 'Lincoln American University',
      location: 'Guyana',
      studentsCount: 0,
      status: 'active' as const,
      session: catalog.session,
      currencyNote: catalog.currencyNote,
      grandTotal: catalog.grandTotal,
      years: catalog.years,
      notes: [...(catalog.notes || []), ...lauNotes.filter((note) => !(catalog.notes || []).includes(note))],
      feeCatalogs: feeCatalogs.map((row) => ({
        ...row,
        notes: [...(row.notes || []), ...lauNotes],
      })),
    }
  })(),
]

export const UNIVERSITIES_BY_COUNTRY: Record<string, string[]> = {
  Guyana: ['Lincoln American University'],
  Russia: [
    'Kalmyk State University',
    'Mari State University',
    'Orenburg State Medical University',
    'Perm State Medical University',
    'Pskov State University',
    'Tambov State University',
    'Tula State University',
    'Tver State Medical University',
  ],
}

export const universities = initialDetailedUniversities
