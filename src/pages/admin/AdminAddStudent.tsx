import { useNavigate } from 'react-router-dom'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StudentForm } from '@/components/forms/StudentForm'
import { useApp } from '@/context/AppContext'

export default function AdminAddStudent() {
  const navigate = useNavigate()
  const { addToast } = useApp()

  const handleSubmit = () => {
    addToast({ title: 'Student added', description: 'New student record has been created successfully.', variant: 'success' })
    navigate('/admin/students')
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Students', href: '/admin/students' }, { label: 'Add Student' }]} />
      <div>
        <h1 className="text-2xl font-bold">Add Student</h1>
        <p className="text-muted-foreground">Register a new student in the system</p>
      </div>
      <StudentForm mode="add" onSubmit={handleSubmit} />
    </div>
  )
}
