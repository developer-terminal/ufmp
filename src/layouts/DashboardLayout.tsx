import { Outlet, Navigate, useLocation } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { Navbar } from '@/components/layout/Navbar'
import { useApp } from '@/context/AppContext'
import { useStudentNotifications } from '@/hooks/useStudentNotifications'
import { useStaffEditNotifications } from '@/hooks/useStaffEditNotifications'
import type { NavItem } from '@/constants'

interface DashboardLayoutProps {
  navItems: NavItem[]
  roleLabel: string
  userName: string
  userRole: string
  notificationCount?: number
}

export function DashboardLayout({ navItems, roleLabel, userName, userRole, notificationCount }: DashboardLayoutProps) {
  const location = useLocation()
  const { activeStudent, role, currentUser, logout, sidebarCollapsed } = useApp()
  const { unreadCount } = useStudentNotifications()
  const staffInbox = useStaffEditNotifications()

  const savedRole = role || (localStorage.getItem('feeflow-role') as any)
  const token = localStorage.getItem('feeflow-token')
  // Basic JWT structural validation: 3 base64url segments, payload decodable
  const isValidJwt = (() => {
    if (!token) return false
    const parts = token.split('.')
    if (parts.length !== 3) return false
    try { JSON.parse(atob(parts[1])); return true } catch { return false }
  })()

  if (token && !isValidJwt) {
    logout()
    return <Navigate to="/login" replace />
  }

  if (!savedRole && !token && !currentUser) {
    return <Navigate to="/login" replace />
  }

  const expected =
    savedRole === 'super-admin' ? '/super-admin'
      : savedRole === 'audit' ? '/audit'
        : savedRole === 'admin' ? '/admin'
          : savedRole === 'university' ? '/university'
            : savedRole === 'student' ? '/student'
              : null
  if (expected && !location.pathname.startsWith(expected)) {
    return <Navigate to={expected} replace />
  }

  if (savedRole === 'student' && currentUser?.mustChangePassword && !location.pathname.startsWith('/student/settings')) {
    return <Navigate to="/student/settings" replace />
  }

  const roleLabels: Record<string, string> = {
    admin: 'Administrator',
    'super-admin': 'Super Administrator',
    audit: 'Audit',
    student: 'Student',
    university: 'University Viewer',
  }

  const displayUserName =
    role === 'student' && activeStudent
      ? activeStudent.name
      : currentUser?.name || userName

  const displayUserRole = currentUser?.role
    ? roleLabels[currentUser.role] || userRole
    : userRole

  const displayNotificationCount = role === 'student'
    ? unreadCount
    : staffInbox.enabled
      ? staffInbox.count
      : (notificationCount || 0)

  const dynamicNavItems = navItems.map((item) => {
    if (role === 'student' && item.title === 'Notifications') {
      return { ...item, badge: displayNotificationCount || undefined }
    }
    if (role === 'super-admin' && item.title === 'Edit Requests') {
      return { ...item, badge: staffInbox.count || undefined }
    }
    return item
  })

  return (
    <div className="min-h-screen bg-background">
      <Sidebar navItems={dynamicNavItems} roleLabel={roleLabel} />
      <div className={sidebarCollapsed ? 'lg:pl-14' : 'lg:pl-72'} style={{ transition: 'padding-left 200ms' }}>
        <Navbar
          userName={displayUserName}
          userRole={displayUserRole}
          notificationCount={displayNotificationCount}
          staffNotifications={staffInbox.items}
          staffInboxHref={staffInbox.inboxHref}
          onStaffNotificationsOpen={() => { void staffInbox.markSeen() }}
        />
        <main className="p-3 lg:p-4">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
