import { Outlet } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { Navbar } from '@/components/layout/Navbar'
import { ToastContainer } from '@/components/common/ToastContainer'
import { useApp } from '@/context/AppContext'
import { notifications } from '@/data/mockData'

interface DashboardLayoutProps {
  navItems: { title: string; href: string; icon: string; badge?: number }[]
  roleLabel: string
  userName: string
  userRole: string
  notificationCount?: number
}

export function DashboardLayout({ navItems, roleLabel, userName, userRole, notificationCount }: DashboardLayoutProps) {
  const { activeStudent, role, clearanceRequests } = useApp()
  const displayUserName = (role === 'student' && activeStudent) ? activeStudent.name : userName

  // Calculate dynamic notifications count if role is student
  let displayNotificationCount = notificationCount
  let dynamicNavItems = navItems

  if (role === 'student') {
    const student = activeStudent || { id: 'student-1' }
    const hasApprovedTuition = clearanceRequests.some(
      (r) => r.studentId === student.id && r.feeType === 'Tuition Fee' && r.status === 'approved'
    )
    const filtered = notifications.filter((n) => {
      if (hasApprovedTuition && n.id === 'n1') return false
      return true
    })
    
    const unreadCount = filtered.filter(n => !n.read).length
    displayNotificationCount = unreadCount
    
    // Override badge count of Notifications item in nav menu
    dynamicNavItems = navItems.map((item) => {
      if (item.title === 'Notifications') {
        return { ...item, badge: unreadCount }
      }
      return item
    })
  }

  return (
    <div className="min-h-screen bg-background">
      <Sidebar navItems={dynamicNavItems} roleLabel={roleLabel} />
      <div className="lg:pl-64">
        <Navbar userName={displayUserName} userRole={userRole} notificationCount={displayNotificationCount} />
        <main className="p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
      <ToastContainer />
    </div>
  )
}
