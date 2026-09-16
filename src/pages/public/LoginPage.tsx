import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { motion } from 'framer-motion'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { APP_NAME, APP_DESCRIPTION, APP_LOGO } from '@/constants'
import { useApp } from '@/context/AppContext'
import { useStudents } from '@/context/StudentContext'
import { useUniversities } from '@/context/UniversityContext'
import { useSessions } from '@/context/SessionContext'
import { apiRequest } from '@/utils/api'
import { portalHome } from '@/utils/portal'

interface LoginForm {
  sdmId: string
  password: string
  rememberMe: boolean
}

const PILLARS = ['Transparent', 'Automated', 'Secure', 'Scalable'] as const

function loginErrorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : ''
  if (
    /incorrect|invalid credentials|unauthorized|sdm id|password|401/i.test(message)
  ) {
    return 'Incorrect credentials'
  }
  if (message.includes('Cannot reach')) return message
  if (message) return message
  return 'Cannot sign in right now. Please try again.'
}

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const navigate = useNavigate()
  const { role, setRole, setActiveStudent, setCurrentUser, addToast } = useApp()
  const { refreshStudents } = useStudents()
  const { refreshUniversities, refreshCatalogUniversities } = useUniversities()
  const { refreshSessions } = useSessions()
  const { register, handleSubmit, watch, formState: { errors } } = useForm<LoginForm>({
    defaultValues: { sdmId: '', password: '', rememberMe: false },
  })

  const sdmIdValue = watch('sdmId')
  const passwordValue = watch('password')

  useEffect(() => {
    if (formError) setFormError('')
  }, [sdmIdValue, passwordValue])

  useEffect(() => {
    const token = localStorage.getItem('feeflow-token')
    const savedRole = localStorage.getItem('feeflow-role') || role
    const isValidJwt = token && token.split('.').length === 3
    if (isValidJwt && savedRole) {
      navigate(portalHome(savedRole), { replace: true })
    } else if (token && !isValidJwt) {
      localStorage.removeItem('feeflow-token')
      localStorage.removeItem('feeflow-role')
      localStorage.removeItem('feeflow-user')
    }
  }, [navigate, role])

  const onSubmit = async (data: LoginForm) => {
    setLoading(true)
    setFormError('')
    const sdmIdLower = data.sdmId.toLowerCase().trim()
    const passwordTrim = data.password.trim()

    try {
      const res = await apiRequest<{ token: string; user: any; mustChangePassword?: boolean }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: sdmIdLower,
          password: passwordTrim,
        }),
      })

      localStorage.setItem('feeflow-token', res.token)
      setRole(res.user.role)
      setCurrentUser({
        id: res.user.id,
        name: res.user.name,
        email: res.user.email,
        role: res.user.role,
        studentId: res.user.studentId,
        universityId: res.user.universityId,
        universityCode: res.user.universityCode,
        universityName: res.user.universityName,
        managedUniversityCodes: res.user.managedUniversityCodes,
        managedLocations: res.user.managedLocations,
        mustChangePassword: Boolean(res.mustChangePassword),
      })
      await Promise.all([
        refreshStudents(),
        refreshUniversities(),
        refreshCatalogUniversities(),
        refreshSessions(),
      ])

      if (res.user.role === 'student' && res.mustChangePassword) {
        addToast({ title: 'Password change required', description: 'Set a new password before using the student portal.', variant: 'warning' })
        navigate('/student/settings')
      } else if (res.user.role === 'student' && res.user.studentId) {
        const studentInfo = await apiRequest<any>('/api/students/me')
        setActiveStudent(studentInfo)
        addToast({ title: 'Welcome back!', description: `Logged in as ${studentInfo.name}`, variant: 'success' })
        navigate('/student/profile')
      } else {
        addToast({ title: 'Welcome back!', description: `Logged in as ${res.user.name}`, variant: 'success' })
        navigate(portalHome(res.user.role))
      }
    } catch (err: unknown) {
      setFormError(loginErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col lg:flex-row"
      style={{
        ['--login-ink' as string]: '#1e1b4b',
        ['--login-surface' as string]: '#eef0ff',
        ['--login-panel' as string]: '#f8f8fc',
        ['--login-mist' as string]: '#c7d2fe',
        ['--login-accent' as string]: '#6366f1',
        ['--login-accent-soft' as string]: '#818cf8',
        fontFamily: '"Sora", ui-sans-serif, system-ui, sans-serif',
      }}
    >
      {/* Brand / hero plane */}
      <section className="relative lg:w-[58%] min-h-[42vh] lg:min-h-screen overflow-hidden text-[color:var(--login-surface)]">
        <div
          className="absolute inset-0"
          style={{
            background: `
              radial-gradient(ellipse 90% 70% at 12% 18%, rgba(99, 102, 241, 0.55) 0%, transparent 55%),
              radial-gradient(ellipse 70% 50% at 88% 82%, rgba(49, 46, 129, 0.95) 0%, transparent 50%),
              linear-gradient(155deg, #312e81 0%, #4338ca 38%, #1e1b4b 100%)
            `,
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage: `
              linear-gradient(rgba(238, 240, 255, 0.12) 1px, transparent 1px),
              linear-gradient(90deg, rgba(238, 240, 255, 0.12) 1px, transparent 1px)
            `,
            backgroundSize: '48px 48px',
            maskImage: 'linear-gradient(to bottom, black 40%, transparent 95%)',
          }}
        />
        <motion.div
          aria-hidden
          className="absolute -right-24 top-1/4 h-[28rem] w-[28rem] rounded-full border border-[color:var(--login-surface)]/10"
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
        />
        <motion.div
          aria-hidden
          className="absolute -right-8 top-[32%] h-[18rem] w-[18rem] rounded-full border border-[color:var(--login-surface)]/15"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.4, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
        />

        <div className="relative z-10 flex h-full flex-col justify-between px-8 py-10 sm:px-12 lg:px-16 lg:py-14 xl:px-20">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="flex items-center gap-5 sm:gap-6"
          >
            <div className="relative shrink-0">
              <div
                aria-hidden
                className="absolute -inset-4 rounded-full bg-[color:var(--login-mist)]/25 blur-2xl"
              />
              <img
                src={APP_LOGO}
                alt={`${APP_NAME} logo`}
                className="relative h-24 w-auto object-contain sm:h-28 lg:h-36 drop-shadow-[0_12px_28px_rgba(15,23,42,0.45)]"
              />
            </div>
            <div className="min-w-0">
              <p
                className="text-3xl sm:text-4xl font-semibold tracking-tight text-[color:var(--login-surface)]"
                style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
              >
                {APP_NAME}
              </p>
              <p className="mt-1 text-sm sm:text-base text-[color:var(--login-surface)]/70 tracking-wide">
                {APP_DESCRIPTION}
              </p>
            </div>
          </motion.div>

          <div className="my-10 lg:my-0 max-w-2xl">
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.08 }}
              className="text-[11px] sm:text-xs uppercase tracking-[0.32em] text-[color:var(--login-mist)]/80 mb-5"
            >
              University Fee Management
            </motion.p>
            <h1
              className="text-[2.35rem] sm:text-5xl xl:text-[3.65rem] leading-[1.08] tracking-tight text-[color:var(--login-surface)]"
              style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
            >
              {['One Platform.', 'One Record.', 'Complete Visibility.'].map((line, i) => (
                <motion.span
                  key={line}
                  initial={{ opacity: 0, y: 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.7, delay: 0.12 + i * 0.12, ease: [0.22, 1, 0.36, 1] }}
                  className={`block ${i === 2 ? 'italic text-transparent bg-clip-text' : ''}`}
                  style={
                    i === 2
                      ? {
                          backgroundImage: 'linear-gradient(90deg, #c7d2fe 0%, #e0e7ff 45%, #a5b4fc 100%)',
                        }
                      : undefined
                  }
                >
                  {line}
                </motion.span>
              ))}
            </h1>
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.8, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="origin-left mt-6 h-px w-28 bg-gradient-to-r from-[color:var(--login-mist)] to-transparent"
            />
            <motion.p
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.35 }}
              className="mt-5 max-w-md text-sm sm:text-[15px] text-[color:var(--login-surface)]/70 leading-relaxed"
            >
              Digitizing the end-to-end fee management lifecycle for modern institutions.
            </motion.p>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.35 }}
            className="space-y-6 max-w-lg"
          >
            <div>
              <p className="text-[11px] uppercase tracking-[0.22em] text-[color:var(--login-surface)]/50 mb-3">
                The Vision
              </p>
              <div className="flex flex-wrap gap-x-3 gap-y-2 text-sm sm:text-[15px] text-[color:var(--login-surface)]/90">
                {PILLARS.map((pillar, i) => (
                  <span key={pillar} className="inline-flex items-center gap-3">
                    {i > 0 && (
                      <span className="text-[color:var(--login-surface)]/30 select-none" aria-hidden>
                        •
                      </span>
                    )}
                    <span>{pillar}</span>
                  </span>
                ))}
              </div>
            </div>
            <p className="text-sm sm:text-[15px] leading-relaxed text-[color:var(--login-surface)]/70">
              A unified fee management ecosystem connecting students, finance teams, and leadership.
            </p>
            <p
              className="text-sm sm:text-base leading-relaxed text-[color:var(--login-mist)]/90 border-l-2 border-[color:var(--login-accent-soft)]/60 pl-4"
              style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
            >
              Simplifying operations, eliminating discrepancies, and delivering absolute financial clarity.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Sign-in */}
      <section
        className="flex flex-1 items-center justify-center px-6 py-12 lg:px-12"
        style={{ backgroundColor: 'var(--login-panel)' }}
      >
        <motion.div
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.55, delay: 0.15 }}
          className="w-full max-w-[400px]"
        >
          <div className="mb-8 lg:hidden flex items-center gap-4">
            <img src={APP_LOGO} alt={`${APP_NAME} logo`} className="h-16 w-auto object-contain sm:h-20" />
            <div>
              <p
                className="text-xl font-semibold text-[color:var(--login-ink)]"
                style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
              >
                {APP_NAME}
              </p>
              <p className="text-xs text-[color:var(--login-ink)]/55">{APP_DESCRIPTION}</p>
            </div>
          </div>

          <div className="mb-8">
            <h2
              className="text-2xl sm:text-3xl text-[color:var(--login-ink)] tracking-tight"
              style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
            >
              Sign in
            </h2>
            <p className="mt-2 text-sm text-[color:var(--login-ink)]/55">
              Access your institution&apos;s fee workspace.
            </p>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-5"
            aria-busy={loading}
          >
            <div className="space-y-2">
              <Label htmlFor="sdmId" className="text-[color:var(--login-ink)]/80">
                SDM ID or Email
              </Label>
              <Input
                id="sdmId"
                placeholder="Enter your SDM ID or Email"
                autoComplete="username"
                disabled={loading}
                className="h-11 bg-white/80 border-[color:var(--login-ink)]/12 focus-visible:ring-[color:var(--login-accent)]"
                {...register('sdmId', { required: 'SDM ID / Email is required' })}
              />
              {errors.sdmId && <p className="text-xs text-red-700">{errors.sdmId.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-[color:var(--login-ink)]/80">
                Password
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  disabled={loading}
                  className="h-11 pr-10 bg-white/80 border-[color:var(--login-ink)]/12 focus-visible:ring-[color:var(--login-accent)]"
                  {...register('password', { required: 'Password is required' })}
                />
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--login-ink)]/40 hover:text-[color:var(--login-ink)] disabled:opacity-50"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && <p className="text-xs text-red-700">{errors.password.message}</p>}
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Checkbox id="remember" {...register('rememberMe')} />
                <Label htmlFor="remember" className="text-sm font-normal cursor-pointer text-[color:var(--login-ink)]/70">
                  Remember me
                </Label>
              </div>
              <Link
                to="/forgot-password"
                className="text-sm font-medium text-[color:var(--login-accent)] hover:text-[color:var(--login-accent-soft)] underline-offset-4 hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            {formError && (
              <p
                role="alert"
                aria-live="polite"
                className="rounded-md border border-red-600/30 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700 text-center"
              >
                {formError}
              </p>
            )}

            <Button
              type="submit"
              size="lg"
              disabled={loading}
              className="w-full h-11 gap-2 text-[15px] font-semibold shadow-none"
              style={{
                backgroundColor: 'var(--login-accent)',
                color: '#ffffff',
              }}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in…
                </>
              ) : (
                'Sign In'
              )}
            </Button>
          </form>

          <p className="mt-10 text-center text-[11px] tracking-wide text-[color:var(--login-ink)]/40">
            {APP_NAME} · Secure institutional access
          </p>
        </motion.div>
      </section>
    </div>
  )
}
