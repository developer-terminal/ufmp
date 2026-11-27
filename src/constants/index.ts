import { universities as REAL_UNIVERSITIES } from '@/data/universities'

export const APP_NAME = 'UFMP'
export const APP_DESCRIPTION = 'University Fee Management Portal'
export const APP_LOGO = '/loho.png'

export const UNIVERSITIES = REAL_UNIVERSITIES

/** 6-year MBBS admission batches (not 1-year academic sessions) */
export const SESSIONS = [
  { id: '2026-2032', name: '2026-2032', startYear: 2026, endYear: 2032 },
  { id: '2025-2031', name: '2025-2031', startYear: 2025, endYear: 2031 },
  { id: '2024-2030', name: '2024-2030', startYear: 2024, endYear: 2030 },
  { id: '2023-2029', name: '2023-2029', startYear: 2023, endYear: 2029 },
  { id: '2022-2028', name: '2022-2028', startYear: 2022, endYear: 2028 },
  { id: '2021-2027', name: '2021-2027', startYear: 2021, endYear: 2027 },
]

export const SESSION_DURATION_YEARS = 6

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

export const PAYMENT_MODES = ['Quick', 'Meduhub', 'Other', 'Direct-U', 'Direct-I', 'Direct-E'] as const

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export type NavChildItem = {
  title: string
  href: string
  icon: string
  badge?: number
}

export type NavItem = {
  title: string
  href: string
  icon: string
  badge?: number
  children?: NavChildItem[]
}

export const STUDENT_NAV: NavItem[] = [
  { title: 'My Profile', href: '/student/profile', icon: 'User' },
  { title: 'Fee Details', href: '/student/fees', icon: 'Receipt' },
  { title: 'Payment History', href: '/student/payments', icon: 'History' },
  { title: 'Notifications', href: '/student/notifications', icon: 'Bell' },
  { title: 'Settings', href: '/student/settings', icon: 'Settings' },
]

export const UNIVERSITY_NAV: NavItem[] = [
  { title: 'Dashboard', href: '/university', icon: 'LayoutDashboard' },
  { title: 'Students', href: '/university/students', icon: 'Users' },
]

export const ADMIN_NAV: NavItem[] = [
  { title: 'Dashboard', href: '/admin', icon: 'LayoutDashboard' },
  {
    title: 'Students',
    href: '/admin/students',
    icon: 'Users',
    children: [
      { title: 'Students', href: '/admin/students', icon: 'Users' },
      { title: 'Add Student', href: '/admin/students/add', icon: 'UserPlus' },
    ],
  },
  {
    title: 'Tver State Medical',
    href: '/admin/tsmu',
    icon: 'Building2',
    children: [
      { title: 'Tver Dashboard', href: '/admin/tsmu', icon: 'LayoutDashboard' },
      { title: 'Tver Students', href: '/admin/tsmu/students', icon: 'Users' },
      { title: 'Tver Fee Structure', href: '/admin/tsmu/universities', icon: 'Building2' },
    ],
  },
  { title: 'University Fee Structure', href: '/admin/universities', icon: 'Building2' },
  { title: 'Academic Session', href: '/admin/sessions', icon: 'Calendar' },
  {
    title: 'Report Generation',
    href: '/admin/reports',
    icon: 'BarChart3',
    children: [
      { title: 'Report Generation', href: '/admin/reports', icon: 'BarChart3' },
      { title: 'Payment History', href: '/admin/payments', icon: 'History' },
    ],
  },
  {
    title: 'Generate Student Document',
    href: '/admin/documents',
    icon: 'FileText',
    children: [
      { title: 'Generate NDC', href: '/admin/documents/ndc', icon: 'FileCheck' },
      { title: 'Generate Demand Letter', href: '/admin/documents/demand-letter', icon: 'FileText' },
    ],
  },
  {
    title: 'Modifications',
    href: '/admin/settings',
    icon: 'Wrench',
    children: [
      { title: 'Modifications', href: '/admin/settings', icon: 'Wrench' },
      { title: 'Master Data', href: '/admin/master-data', icon: 'Database' },
    ],
  },
]

export const AUDIT_NAV: NavItem[] = [
  { title: 'Management Dashboard', href: '/audit', icon: 'LayoutDashboard' },
  { title: 'All Students', href: '/audit/students', icon: 'Users' },
  {
    title: 'Tver State Medical',
    href: '/audit/tsmu',
    icon: 'Building2',
    children: [
      { title: 'Tver Dashboard', href: '/audit/tsmu', icon: 'LayoutDashboard' },
      { title: 'Tver Students', href: '/audit/tsmu/students', icon: 'Users' },
      { title: 'Tver Fee Structure', href: '/audit/tsmu/universities', icon: 'Building2' },
    ],
  },
  { title: 'University Fee Structure', href: '/audit/universities', icon: 'Building2' },
  { title: 'Academic Session', href: '/audit/sessions', icon: 'Calendar' },
  {
    title: 'Report Generation',
    href: '/audit/reports',
    icon: 'FileBarChart',
    children: [
      { title: 'Report Generation', href: '/audit/reports', icon: 'FileBarChart' },
      { title: 'Payment History', href: '/audit/payments', icon: 'History' },
    ],
  },
]

export const SUPER_ADMIN_NAV: NavItem[] = [
  { title: 'Management Dashboard', href: '/super-admin', icon: 'LayoutDashboard' },
  { title: 'Analytics', href: '/super-admin/analytics', icon: 'TrendingUp' },
  { title: 'All Students', href: '/super-admin/students', icon: 'Users' },
  {
    title: 'Tver State Medical',
    href: '/super-admin/tsmu',
    icon: 'Building2',
    children: [
      { title: 'Tver Dashboard', href: '/super-admin/tsmu', icon: 'LayoutDashboard' },
      { title: 'Tver Students', href: '/super-admin/tsmu/students', icon: 'Users' },
      { title: 'Tver Fee Structure', href: '/super-admin/tsmu/universities', icon: 'Building2' },
    ],
  },
  { title: 'University Fee Structure', href: '/super-admin/universities', icon: 'Building2' },
  { title: 'Academic Session', href: '/super-admin/sessions', icon: 'Calendar' },
  { title: 'Admins', href: '/super-admin/admins', icon: 'Shield' },
  { title: 'University Users', href: '/super-admin/university-users', icon: 'Building2' },
  { title: 'Edit Requests', href: '/super-admin/edit-requests', icon: 'Lock' },
  {
    title: 'Report Generation',
    href: '/super-admin/reports',
    icon: 'FileBarChart',
    children: [
      { title: 'Report Generation', href: '/super-admin/reports', icon: 'FileBarChart' },
      { title: 'Payment History', href: '/super-admin/payments', icon: 'History' },
    ],
  },
  { title: 'Activity Audit Logs', href: '/super-admin/logs', icon: 'ShieldAlert' },
  { title: 'Master Data', href: '/super-admin/master-data', icon: 'Database' },
]
