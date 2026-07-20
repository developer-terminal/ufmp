import type { University, UniversityYearFee } from '@/types'

const SESSION = '2026-27'
const INCLUDED = 'Included in tuition fee'

function usdYears(firstTuition: number, yearlyTuition: number, localCharge: number, firstTotal: number): UniversityYearFee[] {
  return Array.from({ length: 6 }, (_, index) => {
    const firstYear = index === 0
    return {
      year: index + 1,
      tuitionFee: firstYear ? firstTuition : yearlyTuition,
      hostelFee: INCLUDED,
      medicalInsurance: INCLUDED,
      otherChargesRub: localCharge,
      messFee: firstYear ? 1500 : 'Optional',
      adminCharge: firstYear ? 1500 : 0,
      totalFee: { usd: firstYear ? firstTotal : yearlyTuition, rub: localCharge },
    }
  })
}

const russiaUniversity = (
  id: string,
  code: string,
  name: string,
  grandTotal: University['grandTotal'],
  years: UniversityYearFee[],
  currencyNote = 'Tuition in USD, local charges in RUB',
  notes?: string[],
): University => ({
  id,
  code,
  name,
  location: 'Russia',
  studentsCount: 0,
  status: 'active',
  session: SESSION,
  currencyNote,
  grandTotal,
  years,
  notes,
})

const initialDetailedUniversities: University[] = [
  russiaUniversity('kalmyk-state-university', 'KSU', 'Kalmyk State University', { usd: 25500, rub: 90000 }, usdYears(5000, 3500, 15000, 8000)),
  russiaUniversity('mari-state-university', 'MSU', 'Mari State University', { usd: 37000, rub: 90000 }, usdYears(6500, 5500, 15000, 9500)),
  russiaUniversity('orenburg-state-medical-university', 'OSMU', 'Orenburg State Medical University', { usd: 42000, rub: 96000 }, usdYears(6500, 6500, 16000, 9500)),
  russiaUniversity('perm-state-medical-university', 'PSMU', 'Perm State Medical University', { usd: 42000, rub: 90000 }, usdYears(6500, 6500, 15000, 9500)),
  russiaUniversity('pskov-state-university', 'PSU', 'Pskov State University', { usd: 30000, rub: 120000 }, usdYears(4500, 4500, 20000, 7500)),
  russiaUniversity(
    'tula-state-university',
    'TSU',
    'Tula State University',
    { usd: 7500, rub: 2058000 },
    Array.from({ length: 6 }, (_, index) => {
      const firstYear = index === 0
      return {
        year: index + 1,
        tuitionFee: firstYear ? { usd: 6000 } : { rub: 360000 },
        hostelFeeRub: 18000,
        medicalInsuranceRub: 10000,
        otherChargesRub: 15000,
        messFee: '-',
        adminCharge: firstYear ? 1500 : 0,
        totalFee: firstYear ? { usd: 7500, rub: 43000 } : { rub: 403000 },
      }
    }),
    'Year 1 in USD + RUB; from Year 2 onward, fully in RUB (rises up to 5%/yr)',
    [
      'Tuition/hostel/medical insurance/other charges may rise up to 5% per year from Year 2 onward, per university inflation policy.',
      'From Year 2 onward, all fees must be paid directly to the university, not through a third party.',
    ],
  ),
  russiaUniversity(
    'tver-state-medical-university',
    'TVSMU',
    'Tver State Medical University',
    { usd: 3000, rub: 3126000 },
    Array.from({ length: 6 }, (_, index) => {
      const firstYear = index === 0
      return {
        year: index + 1,
        tuitionFeeRub: 430000,
        hostelFeeRub: 66000,
        medicalInsuranceRub: 10000,
        otherChargesRub: 15000,
        messFee: firstYear ? 1500 : 0,
        adminCharge: firstYear ? 1500 : 0,
        totalFee: firstYear ? { usd: 3000, rub: 521000 } : { rub: 521000 },
      }
    }),
    'Year 1 in USD + RUB; from Year 2 onward, fully in RUB (rises up to 5%/yr). Private hostel option: $1500/year',
    ['Fees may rise up to 5% per year from Year 2 onward.', 'Govt. hostel fee depends on seat availability; private hostel is $1500/year.'],
  ),
  {
    id: 'lincoln-american-university',
    code: 'LAU',
    name: 'Lincoln American University',
    location: 'Guyana',
    studentsCount: 0,
    status: 'active',
    session: SESSION,
    currencyNote: 'Tuition and fees strictly in USD (5-year MD Physician / MBBS program)',
    grandTotal: { usd: 45000 },
    years: [
      {
        year: 1,
        tuitionFee: 13000,
        hostelFee: 'Approx $3,600 / yr',
        medicalInsurance: 'Included in program',
        otherChargesRub: 0,
        messFee: 'Approx $125 / mo ($1,500 / yr)',
        adminCharge: 0,
        totalFee: { usd: 13000 }
      },
      {
        year: 2,
        tuitionFee: 8000,
        hostelFee: 'Approx $3,600 / yr',
        medicalInsurance: 'Included in program',
        otherChargesRub: 0,
        messFee: 'Approx $125 / mo ($1,500 / yr)',
        adminCharge: 0,
        totalFee: { usd: 8000 }
      },
      {
        year: 3,
        tuitionFee: 8000,
        hostelFee: 'Approx $3,600 / yr',
        medicalInsurance: 'Included in program',
        otherChargesRub: 0,
        messFee: 'Approx $125 / mo ($1,500 / yr)',
        adminCharge: 0,
        totalFee: { usd: 8000 }
      },
      {
        year: 4,
        tuitionFee: 8000,
        hostelFee: 'Approx $3,600 / yr',
        medicalInsurance: 'Included in program',
        otherChargesRub: 0,
        messFee: 'Approx $125 / mo ($1,500 / yr)',
        adminCharge: 0,
        totalFee: { usd: 8000 }
      },
      {
        year: 5,
        tuitionFee: 8000,
        hostelFee: 'Approx $3,600 / yr',
        medicalInsurance: 'Included in program',
        otherChargesRub: 0,
        messFee: 'Approx $125 / mo ($1,500 / yr)',
        adminCharge: 0,
        totalFee: { usd: 8000 }
      }
    ],
    notes: [
      'Program: MD (Physician) - 5 Years duration (Equivalent to MBBS in India). Location: Georgetown, Guyana.',
      'Clinical Rotations Fee: $100 USD / week (Duration: 88 weeks total).',
      'USMLE Electives (Optional): $350 USD / week based upon individual choice.',
      'Other Expenses: Air Tickets as per actuals | Food: Approx $125 USD/mo | Accommodation: Approx $3,600 USD/yr.',
      'Eligibility: NEET Qualified | Minimum 50% aggregate (Gen) / 40% (Reserved) in PCB (CBSE/ICSE) | Minimum Age 17 by Dec 31.'
    ]
  }
]

export const UNIVERSITIES_BY_COUNTRY: Record<string, string[]> = {
  Guyana: [
    'Lincoln American University'
  ],
  Russia: [
    'Kalmyk State University',
    'Mari State University',
    'Orenburg State Medical University',
    'Perm State Medical University',
    'Pskov State University',
    'Tula State University',
    'Tver State Medical University',
  ],
}

export const universities = initialDetailedUniversities
