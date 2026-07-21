import { universities as REAL_UNIVERSITIES } from '@/data/universities'

export const APP_NAME = 'UFM'
export const APP_DESCRIPTION = 'University Fee Management'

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
  { title: 'Payment History', href: '/admin/payments', icon: 'History' },
]

export const SUPER_ADMIN_NAV = [
  { title: 'Executive Dashboard', href: '/super-admin', icon: 'LayoutDashboard' },
  { title: 'Analytics', href: '/super-admin/analytics', icon: 'TrendingUp' },
  { title: 'All Students', href: '/super-admin/students', icon: 'Users' },
  { title: 'Admins', href: '/super-admin/admins', icon: 'Shield' },
  { title: 'Reports', href: '/super-admin/reports', icon: 'FileBarChart' },
  { title: 'Activity Audit Logs', href: '/super-admin/logs', icon: 'ShieldAlert' },
  { title: 'Payment History', href: '/super-admin/payments', icon: 'History' },
]
