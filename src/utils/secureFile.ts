const API_BASE = import.meta.env.VITE_API_URL ?? ''

export function fileRefFromUrl(url: string): string {
  const raw = String(url || '').trim()
  if (!raw) return ''
  if (raw.startsWith('/api/files/')) return raw.slice('/api/files/'.length)
  if (raw.startsWith('/uploads/')) return raw.split('/').pop() || ''
  return raw
}

export async function downloadSecureFile(fileRef: string, fileName?: string): Promise<void> {
  const token = localStorage.getItem('feeflow-token')
  const id = fileRefFromUrl(fileRef)
  if (!id) throw new Error('Missing file reference')

  const response = await fetch(`${API_BASE}/api/files/${encodeURIComponent(id)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    throw new Error(err.error || 'Could not download file')
  }

  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = fileName || 'download'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(objectUrl)
}

export async function openSecureFile(fileRef: string, _fileName?: string): Promise<void> {
  const token = localStorage.getItem('feeflow-token')
  const id = fileRefFromUrl(fileRef)
  if (!id) throw new Error('Missing file reference')

  const response = await fetch(`${API_BASE}/api/files/${encodeURIComponent(id)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    throw new Error(err.error || 'Could not open file')
  }

  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  window.open(objectUrl, '_blank', 'noopener,noreferrer')
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
}
