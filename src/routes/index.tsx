import { createBrowserRouter, Navigate } from 'react-router-dom'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { STUDENT_NAV, ADMIN_NAV, SUPER_ADMIN_NAV } from '@/constants'
import { currentStudent, admins } from '@/data/mockData'

import ErrorPage from '@/pages/public/ErrorPage'
import LoginPage from '@/pages/public/LoginPage'
import NotFoundPage from '@/pages/public/NotFoundPage'

import StudentDashboard from '@/pages/student/StudentDashboard'
import StudentProfile from '@/pages/student/StudentProfile'
import StudentFeeDetails from '@/pages/student/StudentFeeDetails'
import StudentPaymentHistory from '@/pages/student/StudentPaymentHistory'
import StudentNotifications from '@/pages/student/StudentNotifications'
import StudentSettings from '@/pages/student/StudentSettings'

import AdminDashboard from '@/pages/admin/AdminDashboard'
import AdminStudents from '@/pages/admin/AdminStudents'
import AdminAddStudent from '@/pages/admin/AdminAddStudent'
import AdminEditStudent from '@/pages/admin/AdminEditStudent'
import AdminViewStudent from '@/pages/admin/AdminViewStudent'
import AdminFeeUpdate from '@/pages/admin/AdminFeeUpdate'
import AdminUniversities from '@/pages/admin/AdminUniversities'
import AdminSessions from '@/pages/admin/AdminSessions'
import AdminReports from '@/pages/admin/AdminReports'
import AdminSettingsPage from '@/pages/admin/AdminSettingsPage'
import AdminClearancePage from '@/pages/admin/AdminClearancePage'
import AdminPaymentHistory from '@/pages/admin/AdminPaymentHistory'

import SuperAdminDashboard from '@/pages/super-admin/SuperAdminDashboard'
import SuperAdminAnalytics from '@/pages/super-admin/SuperAdminAnalytics'
import SuperAdminStudents from '@/pages/super-admin/SuperAdminStudents'
import SuperAdminAdmins from '@/pages/super-admin/SuperAdminAdmins'
import SuperAdminReports from '@/pages/super-admin/SuperAdminReports'
import SuperAdminLogs from '@/pages/super-admin/SuperAdminLogs'

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/login" replace />, errorElement: <ErrorPage /> },
  { path: '/login', element: <LoginPage />, errorElement: <ErrorPage /> },

  {
    path: '/student',
    element: (
      <DashboardLayout
        navItems={STUDENT_NAV}
        roleLabel="Student Portal"
        userName={currentStudent.name}
        userRole="Student"
        notificationCount={3}
      />
    ),
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <StudentDashboard /> },
      { path: 'profile', element: <StudentProfile /> },
      { path: 'fees', element: <StudentFeeDetails /> },
      { path: 'payments', element: <StudentPaymentHistory /> },
      { path: 'notifications', element: <StudentNotifications /> },
      { path: 'settings', element: <StudentSettings /> },
    ],
  },

  {
    path: '/admin',
    element: (
      <DashboardLayout
        navItems={ADMIN_NAV}
        roleLabel="Admin Portal"
        userName={admins[0].name}
        userRole="Administrator"
      />
    ),
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <AdminDashboard /> },
      { path: 'students', element: <AdminStudents /> },
      { path: 'students/add', element: <AdminAddStudent /> },
      { path: 'students/:id', element: <AdminViewStudent /> },
      { path: 'students/:id/edit', element: <AdminEditStudent /> },
      { path: 'students/:id/fees', element: <AdminFeeUpdate /> },
      { path: 'universities', element: <AdminUniversities /> },
      { path: 'sessions', element: <AdminSessions /> },
      { path: 'reports', element: <AdminReports /> },
      { path: 'settings', element: <AdminSettingsPage /> },
      { path: 'clearance', element: <AdminClearancePage /> },
      { path: 'payments', element: <AdminPaymentHistory /> },
    ],
  },

  {
    path: '/super-admin',
    element: (
      <DashboardLayout
        navItems={SUPER_ADMIN_NAV}
        roleLabel="Super Admin Portal"
        userName="Super Admin"
        userRole="Super Administrator"
      />
    ),
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <SuperAdminDashboard /> },
      { path: 'analytics', element: <SuperAdminAnalytics /> },
      { path: 'students', element: <SuperAdminStudents /> },
      { path: 'admins', element: <SuperAdminAdmins /> },
      { path: 'reports', element: <SuperAdminReports /> },
      { path: 'logs', element: <SuperAdminLogs /> },
      { path: 'payments', element: <AdminPaymentHistory /> },
    ],
  },

  { path: '*', element: <NotFoundPage />, errorElement: <ErrorPage /> },
])
