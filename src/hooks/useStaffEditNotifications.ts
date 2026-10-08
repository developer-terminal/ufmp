import { useCallback, useEffect, useMemo, useState } from 'react'
import type { StudentEditRequest } from '@/types'
import { useApp } from '@/context/AppContext'
import { apiRequest } from '@/utils/api'
import {
  EDIT_REQUESTS_CHANGED_EVENT,
  mapEditRequest,
  notifyEditRequestsChanged,
  requestInboxHref,
  requestNotificationHref,
  requestNotificationTitle,
} from '@/utils/editRequests'

export type StaffNotificationItem = {
  id: string
  title: string
  description: string
  href: string
  status: StudentEditRequest['status']
  seen: boolean
}

export function useStaffEditNotifications() {
  const { role } = useApp()
  const [requests, setRequests] = useState<StudentEditRequest[]>([])
  const [loading, setLoading] = useState(false)

  const enabled = role === 'admin' || role === 'super-admin'

  const refresh = useCallback(async () => {
    if (!enabled) {
      setRequests([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const data = await apiRequest<Record<string, unknown>[]>('/api/edit-requests?inbox=1')
      setRequests((Array.isArray(data) ? data : []).map(mapEditRequest))
    } catch {
      setRequests([])
    } finally {
      setLoading(false)
    }
  }, [enabled])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!enabled) return undefined
    const onChange = () => { void refresh() }
    window.addEventListener(EDIT_REQUESTS_CHANGED_EVENT, onChange)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(() => { void refresh() }, 30_000)
    return () => {
      window.removeEventListener(EDIT_REQUESTS_CHANGED_EVENT, onChange)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [enabled, refresh])

  const markSeen = useCallback(async (ids?: string[]) => {
    if (!enabled) return
    const targetIds = (ids && ids.length > 0
      ? ids
      : requests.filter((r) => !r.seen).map((r) => r.id)
    ).filter(Boolean)
    if (targetIds.length === 0) return

    setRequests((curr) => curr.map((r) => (
      targetIds.includes(r.id) ? { ...r, seen: true } : r
    )))

    try {
      await apiRequest('/api/edit-requests/seen', {
        method: 'POST',
        body: JSON.stringify({ ids: targetIds }),
      })
      notifyEditRequestsChanged()
    } catch {
      void refresh()
    }
  }, [enabled, requests, refresh])

  const items = useMemo<StaffNotificationItem[]>(() => (
    requests.map((request) => ({
      id: request.id,
      title: requestNotificationTitle(request, role),
      description: [request.studentName, request.sdmId].filter(Boolean).join(' · '),
      href: requestNotificationHref(request, role),
      status: request.status,
      seen: Boolean(request.seen),
    }))
  ), [requests, role])

  const unreadCount = useMemo(() => items.filter((item) => !item.seen).length, [items])

  return {
    items,
    count: unreadCount,
    activeCount: items.length,
    unreadCount,
    loading,
    refresh,
    markSeen,
    inboxHref: requestInboxHref(role),
    enabled,
  }
}
