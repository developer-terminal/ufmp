import { useNavigate } from 'react-router-dom'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { StudentForm } from '@/components/forms/StudentForm'
import { useApp } from '@/context/AppContext'
import { useStudents } from '@/context/StudentContext'
import { addStudent } from '@/data/mockData'
import { apiRequest } from '@/utils/api'

export default function AdminAddStudent() {
  const navigate = useNavigate()
  const { addToast, logActivity } = useApp()
  const { source, refreshStudents } = useStudents()

  const handleSubmit = async (data: any) => {
    try {
      if (source === 'api' && localStorage.getItem('feeflow-token')) {
        await apiRequest('/api/students', { method: 'POST', body: JSON.stringify(data) })
        await refreshStudents()
        await logActivity('ADD_STUDENT', `Registered new student: ${data.name} (${data.sdmId})`)
        addToast({ title: 'Student added', description: `${data.name}'s record has been created successfully.`, variant: 'success' })
        navigate('/admin/students')
        return
      }
    } catch {
      // fall through to local add
    }

    const newStudent = addStudent(data)
    await logActivity('ADD_STUDENT', `Registered new student: ${newStudent.name} (${newStudent.sdmId})`)
    addToast({ title: 'Student added', description: `${newStudent.name}'s record has been created successfully.`, variant: 'success' })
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
