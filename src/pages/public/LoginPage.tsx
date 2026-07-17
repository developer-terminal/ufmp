import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { motion } from 'framer-motion'
import { Eye, EyeOff, Shield, CheckCircle, GraduationCap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { APP_NAME } from '@/constants'
import { useApp } from '@/context/AppContext'
import { students } from '@/data/mockData'
import { apiRequest } from '@/utils/api'

interface LoginForm {
  sdmId: string
  password: string
  rememberMe: boolean
}

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const { setRole, setActiveStudent, addToast } = useApp()
  const { register, handleSubmit, formState: { errors } } = useForm<LoginForm>({
    defaultValues: { sdmId: '', password: '', rememberMe: false },
  })

  const onSubmit = async (data: LoginForm) => {
    setLoading(true)
    const sdmIdLower = data.sdmId.toLowerCase().trim()
    const passwordTrim = data.password.trim()

    try {
      // 1. Try backend authentication
      const res = await apiRequest<{ token: string; user: any }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: sdmIdLower,
          password: passwordTrim
        })
      })

      localStorage.setItem('feeflow-token', res.token)
      setRole(res.user.role)

      if (res.user.role === 'student' && res.user.studentId) {
        const studentInfo = await apiRequest<any>(`/api/students/${res.user.studentId}`)
        setActiveStudent(studentInfo)
        addToast({ title: 'Welcome back!', description: `Logged in as ${studentInfo.name}`, variant: 'success' })
        navigate('/student')
      } else {
        addToast({ title: 'Welcome back!', description: `Logged in as ${res.user.name}`, variant: 'success' })
        navigate(res.user.role === 'super-admin' ? '/super-admin' : '/admin')
      }
      return
    } catch (err: any) {
      console.warn('Backend login failed, checking mock credentials fallback:', err.message)

      // 2. Mock Fallback: Admins
      if (sdmIdLower === 'admin@ruseducation.in' && passwordTrim === 'admin') {
        setRole('admin')
        addToast({ title: 'Welcome back!', description: 'Logged in as Administrator (Mock)', variant: 'success' })
        navigate('/admin')
        return
      }

      if (sdmIdLower === 'superadmin@ruseducation.in' && passwordTrim === 'superadmin') {
        setRole('super-admin')
        addToast({ title: 'Welcome back!', description: 'Logged in as Super Admin (Mock)', variant: 'success' })
        navigate('/super-admin')
        return
      }

      // Legacy credentials alias for testing
      if (sdmIdLower === 'admin' && passwordTrim === 'admin123') {
        setRole('admin')
        addToast({ title: 'Welcome back!', description: 'Logged in as Administrator (Mock)', variant: 'success' })
        navigate('/admin')
        return
      }

      if (sdmIdLower === 'superadmin' && passwordTrim === 'super123') {
        setRole('super-admin')
        addToast({ title: 'Welcome back!', description: 'Logged in as Super Admin (Mock)', variant: 'success' })
        navigate('/super-admin')
        return
      }

      // 3. Mock Fallback: Students (SDM ID and Contact Number)
      const foundStudent = students.find(
        (s) => s.sdmId.toLowerCase() === sdmIdLower && s.phone.replace(/\s+/g, '') === passwordTrim.replace(/\s+/g, '')
      )

      if (foundStudent) {
        setRole('student')
        setActiveStudent(foundStudent)
        addToast({ title: 'Welcome back!', description: `Logged in as ${foundStudent.name} (Mock)`, variant: 'success' })
        navigate('/student')
        return
      }

      // 4. Trigger alert error
      addToast({
        title: 'Login Failed',
        description: err.message || 'Invalid credentials. Please verify your SDM ID and Password.',
        variant: 'error'
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-gradient-to-br from-primary/20 via-primary/5 to-background">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_var(--tw-gradient-stops))] from-primary/30 via-transparent to-transparent" />
        <div className="relative z-10 flex flex-col justify-center px-16">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <div className="flex items-center gap-3 mb-8">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <GraduationCap className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-2xl font-bold">{APP_NAME}</h1>
                <p className="text-muted-foreground">Student Fee Management Portal</p>
              </div>
            </div>
            <h2 className="text-4xl font-bold tracking-tight mb-4">
              Manage fees at<br />enterprise scale
            </h2>
            <p className="text-lg text-muted-foreground mb-8 max-w-md">
              Trusted by 200,000+ students across SDM University network. Secure, scalable, and built for the future.
            </p>
            <div className="space-y-4">
              {[
                { icon: Shield, text: 'Protected Access with role-based permissions' },
                { icon: CheckCircle, text: 'Enterprise Security compliant infrastructure' },
              ].map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                    <Icon className="h-4 w-4 text-primary" />
                  </div>
                  <span className="text-sm">{text}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center p-6">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-md">
          <Card className="border-0 shadow-xl glass">
            <CardHeader className="text-center">
              <div className="flex justify-center mb-4 lg:hidden">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <GraduationCap className="h-7 w-7" />
                </div>
              </div>
              <CardTitle className="text-2xl">Welcome back</CardTitle>
              <CardDescription>Sign in with your SDM ID or Email</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="sdmId">SDM ID or Email</Label>
                  <Input id="sdmId" placeholder="rus-sdm-10023 or admin@ruseducation.in" {...register('sdmId', { required: 'SDM ID / Email is required' })} />
                  {errors.sdmId && <p className="text-xs text-destructive">{errors.sdmId.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Contact Number / Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Enter contact number or password"
                      {...register('password', { required: 'Password/Contact number is required' })}
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Checkbox id="remember" {...register('rememberMe')} />
                    <Label htmlFor="remember" className="text-sm font-normal cursor-pointer">Remember me</Label>
                  </div>
                  <Link to="#" className="text-sm text-primary hover:underline">Forgot password?</Link>
                </div>
                <Button type="submit" className="w-full" size="lg" disabled={loading}>
                  {loading ? 'Signing In...' : 'Sign In'}
                </Button>
              </form>
              <div className="mt-6 p-3 rounded-lg bg-muted/50 text-[11px] text-muted-foreground space-y-1">
                <p className="font-medium text-foreground mb-1">Demo Credentials:</p>
                <p><strong>Admin</strong>: <code className="bg-muted px-1 rounded">admin@ruseducation.in</code> / Pass: <code className="bg-muted px-1 rounded">admin</code></p>
                <p><strong>Super Admin</strong>: <code className="bg-muted px-1 rounded">superadmin@ruseducation.in</code> / Pass: <code className="bg-muted px-1 rounded">superadmin</code></p>
                <p><strong>Students</strong> (SDM ID / Phone as Password):</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li><code className="bg-muted px-1 rounded">rus-sdm-10023</code> / <code className="bg-muted px-1 rounded">+91 98765 10023</code></li>
                  <li><code className="bg-muted px-1 rounded">rus-sdm-10045</code> / <code className="bg-muted px-1 rounded">+91 98765 10045</code></li>
                  <li><code className="bg-muted px-1 rounded">rus-sdm-10061</code> / <code className="bg-muted px-1 rounded">+91 98765 10061</code></li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  )
}
