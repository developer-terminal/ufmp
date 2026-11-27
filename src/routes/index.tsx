import { createBrowserRouter, Navigate } from 'react-router-dom'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { STUDENT_NAV, ADMIN_NAV, SUPER_ADMIN_NAV, UNIVERSITY_NAV, AUDIT_NAV } from '@/constants'

import ErrorPage from '@/pages/public/ErrorPage'
import LoginPage from '@/pages/public/LoginPage'
import ForgotPasswordPage from '@/pages/public/ForgotPasswordPage'
import ResetPasswordPage from '@/pages/public/ResetPasswordPage'
import NotFoundPage from '@/pages/public/NotFoundPage'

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
import AdminMasterData from '@/pages/admin/AdminMasterData'
import AdminClearancePage from '@/pages/admin/AdminClearancePage'
import AdminPaymentHistory from '@/pages/admin/AdminPaymentHistory'
import AdminEditNotifications from '@/pages/admin/AdminEditNotifications'
import AdminStudentDocuments from '@/pages/admin/AdminStudentDocuments'

import SuperAdminDashboard from '@/pages/super-admin/SuperAdminDashboard'
import SuperAdminAnalytics from '@/pages/super-admin/SuperAdminAnalytics'
import SuperAdminStudents from '@/pages/super-admin/SuperAdminStudents'
import SuperAdminAdmins from '@/pages/super-admin/SuperAdminAdmins'
import SuperAdminUniversityUsers from '@/pages/super-admin/SuperAdminUniversityUsers'
import SuperAdminEditRequests from '@/pages/super-admin/SuperAdminEditRequests'
import SuperAdminReports from '@/pages/super-admin/SuperAdminReports'
import SuperAdminLogs from '@/pages/super-admin/SuperAdminLogs'

import UniversityDashboard from '@/pages/university/UniversityDashboard'
import UniversityStudents from '@/pages/university/UniversityStudents'

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/login" replace />, errorElement: <ErrorPage /> },
  { path: '/login', element: <LoginPage />, errorElement: <ErrorPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage />, errorElement: <ErrorPage /> },
  { path: '/reset-password', element: <ResetPasswordPage />, errorElement: <ErrorPage /> },

  {
    path: '/student',
    element: (
      <DashboardLayout
        navItems={STUDENT_NAV}
        roleLabel="Student Portal"
        userName="Student"
        userRole="Student"
        notificationCount={0}
      />
    ),
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <Navigate to="/student/profile" replace /> },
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
        userName="Administrator"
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
      { path: 'documents', element: <AdminStudentDocuments /> },
      { path: 'documents/ndc', element: <AdminStudentDocuments defaultDoc="ndc" /> },
      { path: 'documents/demand-letter', element: <AdminStudentDocuments defaultDoc="demand-letter" /> },
      { path: 'settings', element: <AdminSettingsPage /> },
      { path: 'master-data', element: <AdminMasterData /> },
      { path: 'clearance', element: <AdminClearancePage /> },
      { path: 'payments', element: <AdminPaymentHistory /> },
      { path: 'notifications', element: <AdminEditNotifications /> },
      { path: 'tsmu', element: <AdminDashboard /> },
      { path: 'tsmu/students', element: <AdminStudents /> },
      { path: 'tsmu/students/add', element: <AdminAddStudent /> },
      { path: 'tsmu/universities', element: <AdminUniversities /> },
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
      { path: 'universities', element: <AdminUniversities /> },
      { path: 'sessions', element: <AdminSessions /> },
      { path: 'admins', element: <SuperAdminAdmins /> },
      { path: 'university-users', element: <SuperAdminUniversityUsers /> },
      { path: 'edit-requests', element: <SuperAdminEditRequests /> },
      { path: 'reports', element: <SuperAdminReports /> },
      { path: 'logs', element: <SuperAdminLogs /> },
      { path: 'payments', element: <AdminPaymentHistory /> },
      { path: 'master-data', element: <AdminMasterData /> },
      { path: 'tsmu', element: <SuperAdminDashboard /> },
      { path: 'tsmu/students', element: <SuperAdminStudents /> },
      { path: 'tsmu/universities', element: <AdminUniversities /> },
    ],
  },

  {
    path: '/audit',
    element: (
      <DashboardLayout
        navItems={AUDIT_NAV}
        roleLabel="Audit Portal"
        userName="Auditor"
        userRole="Audit"
      />
    ),
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <SuperAdminDashboard /> },
      { path: 'students', element: <SuperAdminStudents /> },
      { path: 'universities', element: <AdminUniversities /> },
      { path: 'sessions', element: <AdminSessions /> },
      { path: 'reports', element: <SuperAdminReports /> },
      { path: 'payments', element: <AdminPaymentHistory /> },
      { path: 'tsmu', element: <SuperAdminDashboard /> },
      { path: 'tsmu/students', element: <SuperAdminStudents /> },
      { path: 'tsmu/universities', element: <AdminUniversities /> },
    ],
  },

  {
    path: '/university',
    element: (
      <DashboardLayout
        navItems={UNIVERSITY_NAV}
        roleLabel="University Portal"
        userName="University"
        userRole="University Viewer"
      />
    ),
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <UniversityDashboard /> },
      { path: 'students', element: <UniversityStudents /> },
      { path: 'students/:id', element: <AdminViewStudent /> },
    ],
  },

  { path: '*', element: <NotFoundPage />, errorElement: <ErrorPage /> },
])
