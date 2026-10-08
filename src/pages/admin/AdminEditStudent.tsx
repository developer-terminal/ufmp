import { useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { Lock, Loader2 } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StudentForm } from '@/components/forms/StudentForm'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useApp } from '@/context/AppContext'
import { useStudents } from '@/context/StudentContext'
import { EmptyState } from '@/components/common/EmptyState'
import { apiRequest } from '@/utils/api'
import { getRecordEditState, mapEditRequest, matchesStudentRequest, notifyEditRequestsChanged } from '@/utils/editRequests'
import { resolveStudentApiKey, studentRouteId } from '@/utils/studentId'
import type { Student } from '@/types'

export default function AdminEditStudent() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { addToast, logActivity, role, currentUser } = useApp()
  const { getStudentById, refreshStudents } = useStudents()
  const contextStudent = getStudentById(id ?? '')
  const [student, setStudent] = useState<Student | null>(null)
  const [loading, setLoading] = useState(true)
  const [checkingAccess, setCheckingAccess] = useState(true)
  const [approvedRequestId, setApprovedRequestId] = useState<string | null>(null)
  const [hasAccess, setHasAccess] = useState(false)

  useEffect(() => {
    if (!id) {
      setLoading(false)
      return
    }
    const apiKey = contextStudent
      ? resolveStudentApiKey(contextStudent, id)
      : id.replace(/^rus-sdm-/i, '')
    setLoading(true)
    apiRequest<Student>(`/api/students/${encodeURIComponent(apiKey)}`)
      .then((data) => setStudent(data))
      .catch(() => setStudent(null))
      .finally(() => setLoading(false))
  }, [id, contextStudent?.id, contextStudent?.sdmId])

  useEffect(() => {
    const target = student || contextStudent
    if (!target) {
      setCheckingAccess(false)
      return
    }

    if (role === 'super-admin') {
      setHasAccess(true)
      setCheckingAccess(false)
      return
    }

    apiRequest<Record<string, unknown>[]>('/api/edit-requests')
      .then((data) => {
        const rows = (Array.isArray(data) ? data : []).map(mapEditRequest)
        if (getRecordEditState(rows, target, currentUser?.id, role) !== 'approved') {
          setHasAccess(false)
          return
        }
        const approved = rows.find((doc) =>
          matchesStudentRequest(doc, target)
          && doc.status === 'approved'
          && doc.requestType !== 'fee-totals',
        )
        setApprovedRequestId(approved?.id || null)
        setHasAccess(true)
      })
      .catch(() => setHasAccess(false))
      .finally(() => setCheckingAccess(false))
  }, [student?.id, student?.sdmId, contextStudent?.id, role, currentUser?.id])

  if (loading) {
    return (
      <div className="flex items-center justify-center p-16 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin" />
        Loading student…
      </div>
    )
  }

  if (!student) {
    return <EmptyState title="Student not found" actionLabel="Back to Students" onAction={() => navigate('/admin/students')} />
  }

  if (checkingAccess) {
    return (
      <div className="flex items-center justify-center p-16 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin" />
        Checking edit approval…
      </div>
    )
  }

  if (!hasAccess) {
    return (
      <Card className="max-w-xl mx-auto mt-10">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-amber-500" />
            Edit Locked
          </CardTitle>
          <CardDescription>
            Editing is frozen until Super Admin approves your request for {student.name}.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button asChild variant="outline">
            <Link to="/admin/students">Back to Students</Link>
          </Button>
          <Button asChild>
            <Link to={`/admin/students/${studentRouteId(student)}`}>View Student</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  const handleSubmit = async (data: any) => {
    const apiKey = resolveStudentApiKey(student, id)
    try {
      await apiRequest(`/api/students/${encodeURIComponent(apiKey)}`, { method: 'PATCH', body: JSON.stringify(data) })
      if (approvedRequestId) {
        try {
          await apiRequest(`/api/edit-requests/${approvedRequestId}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'used' }),
          })
          notifyEditRequestsChanged()
        } catch {
          // non-blocking — edit already saved
        }
      }
      await refreshStudents()
      await logActivity('EDIT_STUDENT', `Updated student details: ${data.name || student.name} (${student.sdmId})`)
      addToast({ title: 'Student updated', description: `${data.name || student.name}'s record has been updated.`, variant: 'success' })
      navigate('/admin/students')
    } catch (err: any) {
      addToast({ title: 'Update failed', description: err.message || 'Could not update student.', variant: 'error' })
    }
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Students', href: '/admin/students' }, { label: student.name }, { label: 'Edit' }]} />
      <div>
        <h1 className="text-2xl font-bold">Edit Student</h1>
        <p className="text-muted-foreground">Update {student.name}'s information</p>
      </div>
      <StudentForm mode="edit" defaultValues={student} onSubmit={handleSubmit} />
    </div>
  )
}
