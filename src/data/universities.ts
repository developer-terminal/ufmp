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
]

const UNIVERSITIES_BY_COUNTRY: Record<string, string[]> = {
  Armenia: [
    'Mkhitar Gosh-Armenian Russian International University'
  ],
  Bangladesh: [
    'Ad Din Womens Medical College',
    'Ad-Din Sakina Medical College and Hospital',
    'Anwar Khan Modern Medical College',
    'Army Medical College, Bogura (Private)',
    'Ad-Din Akij Medical College Hospital',
    'BGC Trust Medical College',
    'Bikrampur Bhuiyan Medical College',
    'Barind Medical College & Hospital',
    'Brahmanbaria Medical College Hospital',
    'Central Medical College',
    'City Medical College',
    'Community Based Medical College',
    'Delta Medical College',
    'Dhaka Central International Medical College & Hospital (DCIMCH)',
    'Dhaka Medical College',
    'Dhaka National Medical College',
    'Diabetic Association Medical College',
    'Dr. Sirajul Islam Medical College',
    'East West Medical College',
    'Eastern Medical College & Hospital',
    'Green Life Medical College',
    'Ibn Sina Medical College',
    'International Medical College',
    'Institute of Applied Health Sciences',
    'Jahurul Islam Medical College',
    'Jalalabad Ragib-Rabeya Medical College and Hospital',
    'Khulna City Medical College',
    'Kumudini Medical College',
    'Khwaja Yunus Ali Medical College & Hospital',
    'Mainamoti Medical College',
    'Marine City Medical College',
    'Marks Medical College',
    'Medical College for Women & Hospital',
    'MH Samorita Medical College',
    'Monno Medical College',
    'North East Medical College',
    'Not Decided(Bangladesh)',
    'Park View Medical College',
    'Popular Medical College',
    'President Abdul Hamid Medical Collage',
    'Prime Medical College',
    'Rangpur Community Medical College',
    'Shahabuddin Medical College',
    "Syhlet Women's Medical College",
    'Shaheed Monsur Ali Medical College Hospital',
    'Tairunnesa Medical College',
    'TMSS Bogra',
    'Universal Medical College',
    'US- Bangla Medical College & Hospital',
    'USTC Medical College',
    'ZH Sikder Womens Medical College'
  ],
  Caribbean: [
    'Lincoln American University',
    'Not Decided(Caribbean)',
    'Victoria University of Barbados'
  ],
  Georgia: [
    'Akaki Tsereteli State University',
    'Alte University',
    'Batumi Shota Rustaveli State University',
    'Caucasus University',
    'David Tvildiani Medical University',
    'East European University',
    'Georgian American University',
    'Georgian National University SEU',
    'Ivane Javakhishvili Tbilisi State University',
    'New Vision University',
    'Tbilisi State Medical University',
    'The University of Georgia'
  ],
  Kyrgyzstan: [
    'International School of Medicine',
    'Jalal-Abad State University, Medical Faculty',
    'Not Decided(Kyrgyzstan)',
    'Osh State University, Medical Faculty'
  ],
  'Not Decided': [
    'Not Decided'
  ],
  Russia: [
    'Altai State Medical University',
    'Bashkir State Medical University',
    'Crimea Federal University',
    'Far Eastern Federal University',
    'IM Sechenov First Moscow State Medical University',
    'Immanuel Kant Baltic Federal University',
    'Ingush State Medical University',
    'Ivanovo State University',
    'Kalmyk State University',
    'Kazan Federal University',
    'Kazan State Medical University',
    'Kemerovo State Medical University',
    'Kemerovo State University',
    'Kuban State Mecial University',
    'Kursk State Medical University',
    'Mari State University',
    'Moscow Aviation Institute',
    'Moscow Engineeting Physics Institute',
    'Moscow Engineering Physics Institute (MEPI)',
    'North Ossetian State Medical Academy',
    'North Western State Medical University',
    'Northern State Medical University',
    'Not Decided(Russia)',
    'National Research Nuclear University MEPhl',
    'Omsk State Medical University',
    'Orel State University',
    'Orenburg State Medical University',
    'Perm State Medical University',
    'Pirogov Russian National Research Medical University',
    'Privolzhsky Research Medical University',
    'Pskov State University',
    'Samara State Medical University',
    'Siberian State Medical University',
    'South Ural State University',
    'Tula State University',
    'Tver State Medical University',
    'Tambov State University',
    'Ural State medical university',
    'Volga University of Science and Technology',
    'Volgograd State Medical University',
    'Yaroslavl State Medical University',
    'kabardino Balkarian State University',
    'lomonosov moscow state university'
  ],
  Uzbekistan: [
    'Samarkand State Medical University',
    'Tashkent Medical academy'
  ]
}

function createDummyUniversity(name: string, location: string): University {
  const words = name.replace(/[^a-zA-Z0-9 ]/g, '').split(' ').filter(Boolean)
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
  const suffix = Array.from(id).reduce((total, character) => total + character.charCodeAt(0), 0).toString().slice(-3)
  const code = `${words.map(w => w[0]).join('').toUpperCase().slice(0, 4) || 'UNI'}${suffix}`
  return {
    id,
    name,
    code,
    location,
    studentsCount: 0,
    status: 'active',
    session: SESSION,
    currencyNote: 'Tuition in USD',
    grandTotal: { usd: 30000 },
    years: Array.from({ length: 6 }, (_, index) => ({
      year: index + 1,
      tuitionFee: index === 0 ? 5000 : 4000,
      hostelFee: 'Included',
      medicalInsurance: 'Included',
      otherChargesRub: 0,
      messFee: 'Optional',
      adminCharge: index === 0 ? 1000 : 0,
      totalFee: { usd: index === 0 ? 6000 : 4000 }
    }))
  }
}

function buildUniversities(): University[] {
  const result: University[] = []
  
  // Track lowercase names of detailed universities to avoid duplicates
  const detailedNames = new Set(initialDetailedUniversities.map(u => u.name.toLowerCase()))
  
  // Push all detailed ones first
  result.push(...initialDetailedUniversities)

  // Generate the rest from the country mapping
  Object.entries(UNIVERSITIES_BY_COUNTRY).forEach(([country, names]) => {
    names.forEach(name => {
      if (!detailedNames.has(name.toLowerCase())) {
        result.push(createDummyUniversity(name, country))
      }
    })
  })

  return result
}

export const universities = buildUniversities()
