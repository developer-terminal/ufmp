import { universities as REAL_UNIVERSITIES } from '@/data/universities'

export const APP_NAME = 'FeeFlow'
export const APP_DESCRIPTION = 'Student Fee Management Portal'

/*
const UNIVERSITY_SOURCE = [
  // Russia
  { name: 'Perm State Medical University', location: 'Russia' },
  { name: 'Orenburg State Medical University', location: 'Russia' },
  { name: 'Tver State Medical University', location: 'Russia' },
  { name: 'Mari State University', location: 'Russia' },
  { name: 'Kazan State Medical University', location: 'Russia' },
  { name: 'Volgograd State Medical University', location: 'Russia' },
  { name: 'Crimea Federal University', location: 'Russia' },
  { name: 'Kursk State Medical University', location: 'Russia' },
  { name: 'I.M. Sechenov First Moscow State Medical University', location: 'Russia' },
  { name: 'Siberian State Medical University', location: 'Russia' },
  { name: 'Altai State Medical University', location: 'Russia' },
  { name: 'Kazan Federal University', location: 'Russia' },
  { name: 'Far Eastern Federal University', location: 'Russia' },
  { name: 'Kuban State Medical University', location: 'Russia' },
  { name: 'Pirogov Russian National Research Medical University', location: 'Russia' },
  { name: 'Samarkand State Medical University', location: 'Uzbekistan' },
  { name: 'Volga University of Science and Technology', location: 'Russia' },
  { name: 'Pskov State University', location: 'Russia' },
  { name: 'Bashkir State Medical University', location: 'Russia' },
  { name: 'Orel State University', location: 'Russia' },
  { name: 'Kemerovo State Medical University', location: 'Russia' },
  { name: 'Kemerovo State University', location: 'Russia' },
  { name: 'Kabardino-Balkarian State University', location: 'Russia' },
  { name: 'Ural State Medical University', location: 'Russia' },
  { name: 'Samara State Medical University', location: 'Russia' },
  { name: 'Immanuel Kant Baltic Federal University', location: 'Russia' },
  { name: 'South Ural State University', location: 'Russia' },
  { name: 'Omsk State Medical University', location: 'Russia' },
  { name: 'North Ossetian State Medical Academy', location: 'Russia' },
  { name: 'North-Western State Medical University', location: 'Russia' },
  { name: 'Northern State Medical University', location: 'Russia' },
  { name: 'Tula State University', location: 'Russia' },
  { name: 'Ivanovo State University', location: 'Russia' },
  { name: 'Privolzhsky Research Medical University', location: 'Russia' },
  { name: 'Moscow Engineering Physics Institute (MEPhI)', location: 'Russia' },
  { name: 'Yaroslavl State Medical University', location: 'Russia' },
  { name: 'Kalmyk State University', location: 'Russia' },
  { name: 'Lomonosov Moscow State University', location: 'Russia' },
  { name: 'National Research Nuclear University MEPhI', location: 'Russia' },
  { name: 'Ingush State Medical University', location: 'Russia' },
  { name: 'Tambov State University', location: 'Russia' },
  { name: 'Moscow Aviation Institute', location: 'Russia' },

  // Kyrgyzstan
  { name: 'Osh State University (Medical Faculty)', location: 'Kyrgyzstan' },
  { name: 'Jalal-Abad State University (Medical Faculty)', location: 'Kyrgyzstan' },
  { name: 'International School of Medicine', location: 'Kyrgyzstan' },

  // Bangladesh
  { name: 'Bikrampur Bhuiyan Medical College', location: 'Bangladesh' },
  { name: 'Marks Medical College', location: 'Bangladesh' },
  { name: 'Medical College for Women & Hospital', location: 'Bangladesh' },
  { name: 'Shahabuddin Medical College', location: 'Bangladesh' },
  { name: 'City Medical College', location: 'Bangladesh' },
  { name: 'Diabetic Association Medical College', location: 'Bangladesh' },
  { name: 'USTC Medical College', location: 'Bangladesh' },
  { name: 'Dhaka National Medical College', location: 'Bangladesh' },
  { name: 'Khulna City Medical College', location: 'Bangladesh' },
  { name: 'International Medical College', location: 'Bangladesh' },
  { name: 'Park View Medical College', location: 'Bangladesh' },
  { name: 'Popular Medical College', location: 'Bangladesh' },
  { name: 'Tairunnesa Medical College', location: 'Bangladesh' },
  { name: "Ad-Din Women's Medical College", location: 'Bangladesh' },
  { name: 'BGC Trust Medical College', location: 'Bangladesh' },
  { name: 'Central Medical College', location: 'Bangladesh' },
  { name: "ZH Sikder Women's Medical College", location: 'Bangladesh' },
  { name: 'Dr. Sirajul Islam Medical College', location: 'Bangladesh' },
  { name: 'East West Medical College', location: 'Bangladesh' },
  { name: 'Marine City Medical College', location: 'Bangladesh' },
  { name: 'Mainamoti Medical College', location: 'Bangladesh' },
  { name: 'TMSS Bogra', location: 'Bangladesh' },
  { name: 'Anwar Khan Modern Medical College', location: 'Bangladesh' },
  { name: 'Ibn Sina Medical College', location: 'Bangladesh' },
  { name: 'Rangpur Community Medical College', location: 'Bangladesh' },
  { name: 'Ad-Din Sakina Medical College and Hospital', location: 'Bangladesh' },
  { name: 'Jahurul Islam Medical College', location: 'Bangladesh' },
  { name: 'Delta Medical College', location: 'Bangladesh' },
  { name: 'Universal Medical College', location: 'Bangladesh' },
  { name: 'Dhaka Medical College', location: 'Bangladesh' },
  { name: 'MH Samorita Medical College', location: 'Bangladesh' },
  { name: 'Eastern Medical College & Hospital', location: 'Bangladesh' },
  { name: 'Dhaka Central International Medical College & Hospital (DCIMCH)', location: 'Bangladesh' },
  { name: 'President Abdul Hamid Medical College', location: 'Bangladesh' },
  { name: "Sylhet Women's Medical College", location: 'Bangladesh' },
  { name: 'Community Based Medical College', location: 'Bangladesh' },
  { name: 'Monno Medical College', location: 'Bangladesh' },
  { name: 'Army Medical College Bogura (Private)', location: 'Bangladesh' },
  { name: 'North East Medical College', location: 'Bangladesh' },
  { name: 'US-Bangla Medical College & Hospital', location: 'Bangladesh' },
  { name: 'Khwaja Yunus Ali Medical College & Hospital', location: 'Bangladesh' },
  { name: 'Brahmanbaria Medical College Hospital', location: 'Bangladesh' },
  { name: 'Shaheed Monsur Ali Medical College Hospital', location: 'Bangladesh' },
  { name: 'Ad-Din Akij Medical College Hospital', location: 'Bangladesh' },
  { name: 'Barind Medical College & Hospital', location: 'Bangladesh' },
  { name: 'Prime Medical College', location: 'Bangladesh' },
  { name: 'Green Life Medical College', location: 'Bangladesh' },
  { name: 'Kumudini Medical College', location: 'Bangladesh' },
  { name: 'Jalalabad Ragib-Rabeya Medical College and Hospital', location: 'Bangladesh' },
  { name: 'Institute of Applied Health Sciences', location: 'Bangladesh' },

  // Georgia
  { name: 'Tbilisi State Medical University', location: 'Georgia' },
  { name: 'Ivane Javakhishvili Tbilisi State University', location: 'Georgia' },
  { name: 'Georgian National University SEU', location: 'Georgia' },
  { name: 'David Tvildiani Medical University', location: 'Georgia' },
  { name: 'New Vision University', location: 'Georgia' },
  { name: 'The University of Georgia', location: 'Georgia' },
  { name: 'Batumi Shota Rustaveli State University', location: 'Georgia' },
  { name: 'Akaki Tsereteli State University', location: 'Georgia' },
  { name: 'East European University', location: 'Georgia' },
  { name: 'Georgian American University', location: 'Georgia' },
  { name: 'Alte University', location: 'Georgia' },
  { name: 'Caucasus University', location: 'Georgia' },

  // Other
  { name: 'Lincoln American University', location: 'Other' },
  { name: 'Victoria University of Barbados', location: 'Other' },
  { name: 'Mkhitar Gosh-Armenian Russian International University', location: 'Other' },
  { name: 'Tashkent Medical Academy', location: 'Uzbekistan' },
]

function makeUniversityCode(name: string, index: number): string {
  const words = name
    .replace(/[^a-zA-Z0-9 ]/g, ' ')
    .split(' ')
    .filter(Boolean)
  const initials = words.slice(0, 4).map((word) => word[0]).join('').toUpperCase()
  const suffix = String(index + 1).padStart(3, '0')
  return `${initials || 'UNI'}${suffix}`
}
*/

export const UNIVERSITIES = REAL_UNIVERSITIES

export const SESSIONS = [
  { id: 'ses-1', name: '2024-25', startYear: 2024, endYear: 2025 },
  { id: 'ses-2', name: '2025-26', startYear: 2025, endYear: 2026 },
  { id: 'ses-3', name: '2026-27', startYear: 2026, endYear: 2027 },
  { id: 'ses-4', name: '2023-24', startYear: 2023, endYear: 2024 },
]

export const COURSES = ['MBBS']

export const FEE_TYPES = [
  'Academic Fee',
  'Hostel Fee',
  'Library Fee',
  'Lab Fee',
  'Examination Fee',
  'Transport Fee',
  'Sports Fee',
  'Development Fee',
]

export const PAYMENT_MODES = ['Online', 'Cash', 'Cheque', 'UPI', 'Bank Transfer'] as const

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const STUDENT_NAV = [
  { title: 'Dashboard', href: '/student', icon: 'LayoutDashboard' },
  { title: 'My Profile', href: '/student/profile', icon: 'User' },
  { title: 'Fee Details', href: '/student/fees', icon: 'Receipt' },
  { title: 'Payment History', href: '/student/payments', icon: 'History' },
  { title: 'Notifications', href: '/student/notifications', icon: 'Bell', badge: 3 },
  { title: 'Settings', href: '/student/settings', icon: 'Settings' },
]

export const ADMIN_NAV = [
  { title: 'Dashboard', href: '/admin', icon: 'LayoutDashboard' },
  { title: 'Students', href: '/admin/students', icon: 'Users' },
  { title: 'Add Student', href: '/admin/students/add', icon: 'UserPlus' },
  { title: 'Universities', href: '/admin/universities', icon: 'Building2' },
  { title: 'Sessions', href: '/admin/sessions', icon: 'Calendar' },
  { title: 'Reports', href: '/admin/reports', icon: 'BarChart3' },
  { title: 'Modifications', href: '/admin/settings', icon: 'Wrench' },
  { title: 'Clearance Section', href: '/admin/clearance', icon: 'FileCheck' },
]

export const SUPER_ADMIN_NAV = [
  { title: 'Executive Dashboard', href: '/super-admin', icon: 'LayoutDashboard' },
  { title: 'Analytics', href: '/super-admin/analytics', icon: 'TrendingUp' },
  { title: 'All Students', href: '/super-admin/students', icon: 'Users' },
  { title: 'Admins', href: '/super-admin/admins', icon: 'Shield' },
  { title: 'Reports', href: '/super-admin/reports', icon: 'FileBarChart' },
]
