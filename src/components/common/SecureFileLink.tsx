import { useState } from 'react'
import { downloadSecureFile, openSecureFile } from '@/utils/secureFile'

type SecureFileLinkProps = {
  href: string
  fileName?: string
  children: React.ReactNode
  className?: string
  mode?: 'download' | 'open'
}

export function SecureFileLink({
  href,
  fileName,
  children,
  className,
  mode = 'open',
}: SecureFileLinkProps) {
  const [busy, setBusy] = useState(false)

  return (
    <button
      type="button"
      className={className}
      disabled={busy || !href}
      onClick={async () => {
        try {
          setBusy(true)
          if (mode === 'download') {
            await downloadSecureFile(href, fileName)
          } else {
            await openSecureFile(href, fileName)
          }
        } catch (error) {
          console.error('[secure-file]', error)
          window.alert(error instanceof Error ? error.message : 'Could not access file')
        } finally {
          setBusy(false)
        }
      }}
    >
      {busy ? 'Opening…' : children}
    </button>
  )
}
