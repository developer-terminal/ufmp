import { Link } from 'react-router-dom'
import { Home, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
      <p className="text-8xl font-bold text-primary/20">404</p>
      <h1 className="text-2xl font-bold mt-4">Page not found</h1>
      <p className="text-muted-foreground mt-2 max-w-md">
        The page you're looking for doesn't exist or has been moved.
      </p>
      <div className="flex gap-3 mt-6">
        <Button variant="outline" asChild>
          <Link to="/login"><ArrowLeft className="h-4 w-4 mr-2" /> Back to Login</Link>
        </Button>
        <Button asChild>
          <Link to="/student"><Home className="h-4 w-4 mr-2" /> Go to Dashboard</Link>
        </Button>
      </div>
    </div>
  )
}
