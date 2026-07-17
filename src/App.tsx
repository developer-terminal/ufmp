import { RouterProvider } from 'react-router-dom'
import { ThemeProvider } from '@/context/ThemeContext'
import { AppProvider } from '@/context/AppContext'
import { UniversityProvider } from '@/context/UniversityContext'
import { TooltipProvider } from '@/components/ui/tooltip'
import { router } from '@/routes'

function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <UniversityProvider>
          <TooltipProvider>
            <RouterProvider router={router} />
          </TooltipProvider>
        </UniversityProvider>
      </AppProvider>
    </ThemeProvider>
  )
}

export default App
