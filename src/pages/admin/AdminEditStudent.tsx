import { useNavigate, useParams } from 'react-router-dom'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StudentForm } from '@/components/forms/StudentForm'
import { useApp } from '@/context/AppContext'
import { useStudents } from '@/context/StudentContext'
import { EmptyState } from '@/components/common/EmptyState'
import { apiRequest } from '@/utils/api'
import { resolveStudentApiKey } from '@/utils/studentId'

export default function AdminEditStudent() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { addToast, logActivity } = useApp()
  const { getStudentById, refreshStudents } = useStudents()
  const student = getStudentById(id ?? '')

  if (!student) {
    return <EmptyState title="Student not found" actionLabel="Back to Students" onAction={() => navigate('/admin/students')} />
  }

  const handleSubmit = async (data: any) => {
    const apiKey = resolveStudentApiKey(student, id)
    try {
      await apiRequest(`/api/students/${encodeURIComponent(apiKey)}`, { method: 'PATCH', body: JSON.stringify(data) })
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
