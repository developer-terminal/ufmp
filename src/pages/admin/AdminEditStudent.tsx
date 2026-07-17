import { useNavigate, useParams } from 'react-router-dom'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StudentForm } from '@/components/forms/StudentForm'
import { getStudentById } from '@/data/mockData'
import { useApp } from '@/context/AppContext'
import { EmptyState } from '@/components/common/EmptyState'

export default function AdminEditStudent() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { addToast } = useApp()
  const student = getStudentById(id ?? '')

  if (!student) {
    return <EmptyState title="Student not found" actionLabel="Back to Students" onAction={() => navigate('/admin/students')} />
  }

  const handleSubmit = () => {
    addToast({ title: 'Student updated', description: `${student.name}'s record has been updated.`, variant: 'success' })
    navigate('/admin/students')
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
