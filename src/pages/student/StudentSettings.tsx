import { useForm } from 'react-hook-form'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Separator } from '@/components/ui/separator'
import { EmptyState } from '@/components/common/EmptyState'
import { useApp } from '@/context/AppContext'
import { useStudentSelf } from '@/hooks/useStudentSelf'

export default function StudentSettings() {
  const { addToast } = useApp()
  const { student, loading, error } = useStudentSelf()
  const profileForm = useForm({ defaultValues: { name: '', email: '', phone: '' } })
  const passwordForm = useForm({ defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' } })

  if (loading) return <div className="text-muted-foreground">Loading settings...</div>
  if (!student || error) {
    return <EmptyState title="Settings unavailable" description={error || 'Please log in again.'} />
  }

  const onProfileSave = () => {
    addToast({ title: 'Profile updated', description: 'Your profile settings have been saved.', variant: 'success' })
  }

  const onPasswordSave = () => {
    addToast({ title: 'Password updated', description: 'Your password has been changed successfully.', variant: 'success' })
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Settings' }]} />
      <h1 className="text-2xl font-bold">Settings</h1>

      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="password">Password</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Profile Settings</CardTitle>
              <CardDescription>Update your personal information</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={profileForm.handleSubmit(onProfileSave)} className="space-y-4 max-w-md">
                <div className="space-y-2"><Label>Name</Label><Input defaultValue={student.name} {...profileForm.register('name')} /></div>
                <div className="space-y-2"><Label>Email</Label><Input type="email" defaultValue={student.email} {...profileForm.register('email')} /></div>
                <div className="space-y-2"><Label>Phone</Label><Input defaultValue={student.phone} {...profileForm.register('phone')} /></div>
                <Button type="submit">Save Changes</Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="password" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Change Password</CardTitle>
              <CardDescription>Update your passport number (password)</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={passwordForm.handleSubmit(onPasswordSave)} className="space-y-4 max-w-md">
                <div className="space-y-2"><Label>Current Password</Label><Input type="password" {...passwordForm.register('currentPassword')} /></div>
                <div className="space-y-2"><Label>New Password</Label><Input type="password" {...passwordForm.register('newPassword')} /></div>
                <div className="space-y-2"><Label>Confirm Password</Label><Input type="password" {...passwordForm.register('confirmPassword')} /></div>
                <Button type="submit">Update Password</Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Notification Preferences</CardTitle>
              <CardDescription>Choose what notifications you receive</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {[
                { label: 'Fee due reminders', desc: 'Get notified before fee deadlines' },
                { label: 'Payment confirmations', desc: 'Receive alerts when payments are processed' },
                { label: 'Announcements', desc: 'University and portal announcements' },
                { label: 'Email notifications', desc: 'Receive notifications via email' },
              ].map((item) => (
                <div key={item.label}>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-sm">{item.label}</p>
                      <p className="text-xs text-muted-foreground">{item.desc}</p>
                    </div>
                    <Switch defaultChecked />
                  </div>
                  <Separator className="mt-4" />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
