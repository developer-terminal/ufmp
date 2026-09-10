import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Menu, Moon, Sun, Bell, LogOut, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useTheme } from '@/context/ThemeContext'
import { useApp } from '@/context/AppContext'
import { APP_DESCRIPTION } from '@/constants'
import { getInitials } from '@/utils/format'
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'

interface NavbarProps {
  userName: string
  userRole: string
  notificationCount?: number
}

export function Navbar({ userName, userRole, notificationCount = 0 }: NavbarProps) {
  const { theme, toggleTheme } = useTheme()
  const { setSidebarOpen, logout } = useApp()
  const navigate = useNavigate()
  const [apiHealth, setApiHealth] = useState<'ok' | 'down' | 'checking'>('checking')

  useEffect(() => {
    let cancelled = false
    const checkHealth = async () => {
      try {
        const res = await fetch('/api/health')
        const data = await res.json()
        if (!cancelled) {
          setApiHealth(res.ok && data.database === 'connected' ? 'ok' : 'down')
        }
      } catch {
        if (!cancelled) setApiHealth('down')
      }
    }
    void checkHealth()
    const interval = setInterval(checkHealth, 30000)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <TooltipProvider>
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/80 backdrop-blur-xl px-3 lg:px-4">
        <Button variant="ghost" size="icon" className="lg:hidden h-8 w-8" onClick={() => setSidebarOpen(true)}>
          <Menu className="h-4 w-4" />
        </Button>

        <div className="header-marquee min-w-0 flex-1 mx-1 sm:mx-2" aria-label={APP_DESCRIPTION}>
          <span className="header-marquee-track">{APP_DESCRIPTION}</span>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <span
              className={`inline-flex h-2.5 w-2.5 rounded-full ${
                apiHealth === 'ok' ? 'bg-emerald-500' : apiHealth === 'down' ? 'bg-destructive' : 'bg-amber-500'
              }`}
              aria-label="API health"
            />
          </TooltipTrigger>
          <TooltipContent>
            {apiHealth === 'ok' ? 'API connected' : apiHealth === 'down' ? 'API unavailable' : 'Checking API...'}
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" onClick={toggleTheme}>
              {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Toggle theme</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" className="relative" asChild>
              <Link to={userRole.toLowerCase().includes('student') ? '/student/notifications' : '#'}>
                <Bell className="h-5 w-5" />
                {notificationCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-white">
                    {notificationCount > 9 ? '9+' : notificationCount}
                  </span>
                )}
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Notifications</TooltipContent>
        </Tooltip>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="flex items-center gap-2 px-2">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-primary/10 text-primary text-xs">{getInitials(userName)}</AvatarFallback>
              </Avatar>
              <div className="hidden md:block text-left">
                <p className="text-sm font-medium leading-none">{userName}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{userRole}</p>
              </div>
              <ChevronDown className="h-4 w-4 text-muted-foreground hidden md:block" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>My Account</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleLogout} className="flex items-center gap-2 text-destructive cursor-pointer">
              <LogOut className="h-4 w-4" /> Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>
    </TooltipProvider>
  )
}
