import { Outlet, Navigate } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { Navbar } from '@/components/layout/Navbar'
import { ToastContainer } from '@/components/common/ToastContainer'
import { useApp } from '@/context/AppContext'

interface DashboardLayoutProps {
  navItems: { title: string; href: string; icon: string; badge?: number }[]
  roleLabel: string
  userName: string
  userRole: string
  notificationCount?: number
}

export function DashboardLayout({ navItems, roleLabel, userName, userRole, notificationCount }: DashboardLayoutProps) {
  const { activeStudent, role, clearanceRequests, currentUser, logout, sidebarCollapsed } = useApp()

  const savedRole = role || (localStorage.getItem('feeflow-role') as any)
  const token = localStorage.getItem('feeflow-token')
  const isValidJwt = token && token.split('.').length === 3

  if (token && !isValidJwt) {
    logout()
    return <Navigate to="/login" replace />
  }

  if (!savedRole && !token && !currentUser) {
    return <Navigate to="/login" replace />
  }

  const roleLabels: Record<string, string> = {
    admin: 'Administrator',
    'super-admin': 'Super Administrator',
    student: 'Student',
  }

  const displayUserName =
    role === 'student' && activeStudent
      ? activeStudent.name
      : currentUser?.name || userName

  const displayUserRole = currentUser?.role
    ? roleLabels[currentUser.role] || userRole
    : userRole

  // Calculate dynamic notifications count if role is student
  let displayNotificationCount = notificationCount
  let dynamicNavItems = navItems

  if (role === 'student') {
    const student = activeStudent
    const hasApprovedTuition = clearanceRequests.some(
      (r) => r.studentId === student?.id && r.feeType === 'Tuition Fee' && r.status === 'approved'
    )
    displayNotificationCount = hasApprovedTuition ? 0 : 0

    dynamicNavItems = navItems.map((item) => {
      if (item.title === 'Notifications') {
        return { ...item, badge: displayNotificationCount }
      }
      return item
    })
  }

  return (
    <div className="min-h-screen bg-background">
      <Sidebar navItems={dynamicNavItems} roleLabel={roleLabel} />
      <div className={sidebarCollapsed ? 'lg:pl-14' : 'lg:pl-56'} style={{ transition: 'padding-left 200ms' }}>
        <Navbar userName={displayUserName} userRole={displayUserRole} notificationCount={displayNotificationCount} />
        <main className="p-3 lg:p-4">
          <Outlet />
        </main>
      </div>
      <ToastContainer />
    </div>
  )
}
