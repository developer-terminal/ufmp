import { RouterProvider } from 'react-router-dom'
import { ThemeProvider } from '@/context/ThemeContext'
import { AppProvider } from '@/context/AppContext'
import { StudentProvider } from '@/context/StudentContext'
import { UniversityProvider } from '@/context/UniversityContext'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'
import { router } from '@/routes'

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AppProvider>
          <StudentProvider>
            <UniversityProvider>
              <TooltipProvider>
                <RouterProvider router={router} />
              </TooltipProvider>
            </UniversityProvider>
          </StudentProvider>
        </AppProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}

export default App
