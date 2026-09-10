import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Notification } from '@/types'
import { useApp } from '@/context/AppContext'
import { apiRequest } from '@/utils/api'

export function useStudentNotifications() {
  const { currentUser, role } = useApp()
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    if (role !== 'student' || !currentUser?.studentId) {
      setNotifications([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const data = await apiRequest<Notification[]>('/api/notifications')
      setNotifications(Array.isArray(data) ? data : [])
    } catch {
      setNotifications([])
    } finally {
      setLoading(false)
    }
  }, [role, currentUser?.studentId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const unread = useMemo(() => notifications.filter((n) => !n.read), [notifications])

  const markRead = async (id: string) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' })
      setNotifications((curr) => curr.map((n) => (n.id === id ? { ...n, read: true } : n)))
    } catch {
      // ignore
    }
  }

  const markAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' })
      setNotifications((curr) => curr.map((n) => ({ ...n, read: true })))
    } catch {
      // ignore
    }
  }

  return {
    notifications,
    unread,
    unreadCount: unread.length,
    loading,
    refresh,
    markRead,
    markAllRead,
  }
}
