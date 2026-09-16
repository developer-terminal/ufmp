import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '@/utils/api'
import {
  LAST_RECORD_UPDATED_EVENT,
  type LastStudentRecordUpdate,
} from '@/utils/lastRecordUpdate'

const POLL_MS = 5000

export function useLastStudentRecordUpdate(enabled: boolean) {
  const [update, setUpdate] = useState<LastStudentRecordUpdate | null>(null)

  const refresh = useCallback(async () => {
    if (!enabled) return
    try {
      const data = await apiRequest<LastStudentRecordUpdate>('/api/students/last-record-update')
      setUpdate(data?.adminName && data.updatedAt ? data : null)
    } catch {
      // Keep the last known line if a poll fails.
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled) {
      setUpdate(null)
      return
    }

    let cancelled = false
    const load = async () => {
      if (!cancelled) await refresh()
    }
    void load()

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, POLL_MS)

    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const onUpdated = () => {
      void refresh()
    }

    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener(LAST_RECORD_UPDATED_EVENT, onUpdated)
    window.addEventListener('focus', onVisible)

    return () => {
      cancelled = true
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener(LAST_RECORD_UPDATED_EVENT, onUpdated)
      window.removeEventListener('focus', onVisible)
    }
  }, [enabled, refresh])

  return update
}
