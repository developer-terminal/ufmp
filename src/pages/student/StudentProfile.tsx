import { motion } from 'framer-motion'
import { Mail, Phone, MapPin, Building, Calendar } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { currentStudent } from '@/data/mockData'
import { getInitials, maskPassport } from '@/utils/format'
import { useApp } from '@/context/AppContext'

export default function StudentProfile() {
  const { activeStudent } = useApp()
  const s = activeStudent || currentStudent

  const fields = [
    { icon: Building, label: 'University', value: s.university },
    { icon: Calendar, label: 'Admission Session', value: s.session },
    { icon: Mail, label: 'Email', value: s.email },
    { icon: Phone, label: 'Phone', value: s.phone },
    { icon: MapPin, label: 'Address', value: s.address },
  ]

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'My Profile' }]} />
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
              <Avatar className="h-24 w-24">
                <AvatarFallback className="text-2xl bg-primary/10 text-primary">{getInitials(s.name)}</AvatarFallback>
              </Avatar>
              <div className="flex-1 text-center sm:text-left">
                <h1 className="text-2xl font-bold">{s.name}</h1>
                <p className="text-muted-foreground mt-1">SDM ID: {s.sdmId}</p>
                <div className="flex flex-wrap gap-2 mt-3 justify-center sm:justify-start">
                  <Badge variant="outline">{s.session}</Badge>
                  <Badge variant={s.status === 'active' ? 'success' : 'destructive'}>{s.status}</Badge>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Personal Information</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between py-2 border-b">
              <span className="text-sm text-muted-foreground">SDM ID</span>
              <span className="text-sm font-medium">{s.sdmId}</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-sm text-muted-foreground">Passport Number</span>
              <span className="text-sm font-medium font-mono">{maskPassport(s.passportNumber)}</span>
            </div>
            {fields.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-start gap-3 py-2">
                <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-sm font-medium">{value}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Hostel & Guardian Details</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between py-2 border-b">
              <span className="text-sm text-muted-foreground">Hostel Block</span>
              <span className="text-sm font-medium">Block {s.hostelBlock}</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-sm text-muted-foreground">Room Number</span>
              <span className="text-sm font-medium">{s.hostelRoom}</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-sm text-muted-foreground">Guardian Name</span>
              <span className="text-sm font-medium">{s.guardianName}</span>
            </div>
            <div className="flex justify-between py-2 border-b">
              <span className="text-sm text-muted-foreground">Relation</span>
              <span className="text-sm font-medium">{s.guardianRelation}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-sm text-muted-foreground">Guardian Phone</span>
              <span className="text-sm font-medium">{s.guardianPhone}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
