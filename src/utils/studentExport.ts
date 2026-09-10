import { studentListQuery, type StudentListParams } from '@/types/studentList'

const API_BASE = import.meta.env.VITE_API_URL ?? ''

export async function downloadStudentExport(params: StudentListParams, filename = 'students.csv') {
  const token = localStorage.getItem('feeflow-token')
  const qs = studentListQuery({ ...params, page: undefined, limit: undefined })
  const response = await fetch(`${API_BASE}/api/students/export${qs}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  })
  if (!response.ok) {
    const err = await response.json().catch(() => ({} as { error?: string }))
    throw new Error(err.error || 'Export failed')
  }
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
