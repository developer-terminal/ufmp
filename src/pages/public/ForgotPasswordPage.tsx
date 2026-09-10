import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { apiRequest } from '@/utils/api'

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{ message: string; emailConfigured: boolean } | null>(null)
  const [error, setError] = useState('')

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const data = await apiRequest<{ ok: boolean; message: string; emailConfigured: boolean }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ identifier }),
      })
      setResult({ message: data.message, emailConfigured: data.emailConfigured })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Request failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <Card className="w-full max-w-md border-0 shadow-xl">
        <CardHeader>
          <CardTitle>Reset password</CardTitle>
          <CardDescription>Enter your SDM ID or email. We never confirm whether an account exists.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="identifier">SDM ID or Email</Label>
              <Input id="identifier" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
            </div>
            {result && (
              <p className="text-sm text-muted-foreground">
                {result.emailConfigured
                  ? result.message
                  : 'Password reset email is not configured on this server. Set SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM, or ask an administrator to set your password.'}
              </p>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading}>{loading ? 'Submitting...' : 'Send reset instructions'}</Button>
            <p className="text-center text-sm"><Link to="/login" className="text-primary hover:underline">Back to sign in</Link></p>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
