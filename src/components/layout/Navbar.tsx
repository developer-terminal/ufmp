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
import { showsLastRecordUpdate } from '@/utils/portal'
import { formatLastRecordStamp, lastRecordUpdateLabel } from '@/utils/lastRecordUpdate'
import { useLastStudentRecordUpdate } from '@/hooks/useLastStudentRecordUpdate'
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import type { StaffNotificationItem } from '@/hooks/useStaffEditNotifications'

interface NavbarProps {
  userName: string
  userRole: string
  notificationCount?: number
  staffNotifications?: StaffNotificationItem[]
  staffInboxHref?: string
  /** Mark staff inbox items as viewed when the bell dropdown opens. */
  onStaffNotificationsOpen?: () => void
}

export function Navbar({
  userName,
  userRole,
  notificationCount = 0,
  staffNotifications = [],
  staffInboxHref = '/admin/notifications',
  onStaffNotificationsOpen,
}: NavbarProps) {
  const { theme, toggleTheme } = useTheme()
  const { setSidebarOpen, logout, role } = useApp()
  const navigate = useNavigate()
  const [apiHealth, setApiHealth] = useState<'ok' | 'down' | 'checking'>('checking')
  const showLastUpdate = showsLastRecordUpdate(role)
  const lastRecordUpdate = useLastStudentRecordUpdate(showLastUpdate)
  const lastRecordStamp = lastRecordUpdate?.updatedAt ? formatLastRecordStamp(lastRecordUpdate.updatedAt) : null
  const lastRecordLabel = lastRecordUpdate && lastRecordStamp
    ? lastRecordUpdateLabel(lastRecordUpdate)
    : null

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

        {role === 'student' ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className="relative" asChild>
                <Link to="/student/notifications">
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
        ) : role === 'admin' || role === 'super-admin' ? (
          <DropdownMenu onOpenChange={(open) => {
            if (open) onStaffNotificationsOpen?.()
          }}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
                <Bell className="h-5 w-5" />
                {notificationCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-white">
                    {notificationCount > 9 ? '9+' : notificationCount}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 p-0">
              <DropdownMenuLabel className="px-3 py-2">
                {role === 'super-admin' ? 'Pending edit requests' : 'My edit requests'}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {staffNotifications.length === 0 ? (
                <p className="px-3 py-6 text-sm text-muted-foreground text-center">
                  {role === 'super-admin'
                    ? 'No requests waiting for approval.'
                    : 'No pending or approved requests yet.'}
                </p>
              ) : (
                <div className="max-h-80 overflow-y-auto py-1">
                  {staffNotifications.map((item) => (
                    <DropdownMenuItem key={item.id} asChild className="cursor-pointer items-start gap-2 px-3 py-2">
                      <Link to={item.href}>
                        <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                          !item.seen
                            ? 'bg-destructive'
                            : item.status === 'approved' ? 'bg-emerald-500' : 'bg-amber-500'
                        }`} />
                        <span className="min-w-0">
                          <span className={`block text-sm leading-snug ${!item.seen ? 'font-semibold' : 'font-medium'}`}>{item.title}</span>
                          <span className="block text-xs text-muted-foreground truncate">{item.description}</span>
                        </span>
                      </Link>
                    </DropdownMenuItem>
                  ))}
                </div>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild className="cursor-pointer justify-center text-xs font-medium">
                <Link to={staffInboxHref}>View all</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button variant="ghost" size="icon" className="relative" disabled aria-label="Notifications">
            <Bell className="h-5 w-5" />
          </Button>
        )}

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
      {showLastUpdate && lastRecordUpdate?.adminName && lastRecordStamp && (
        <div className="flex justify-center bg-gradient-to-r from-transparent via-red-50 to-transparent px-2 py-2 sm:px-4 dark:via-red-950/40">
          <p
            className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-full border border-red-200/80 bg-white px-2.5 py-1 text-center text-[11px] leading-snug text-red-700 shadow-sm dark:border-red-800/70 dark:bg-red-950/70 dark:text-red-300 sm:gap-x-2 sm:px-4 sm:text-xs"
            title={lastRecordLabel || undefined}
          >
            <span className="inline-flex h-1.5 w-1.5 shrink-0 rounded-full bg-red-500 motion-safe:animate-pulse" aria-hidden />
            <span className="font-semibold tracking-tight">{lastRecordUpdate.adminName}</span>
            <span className="text-red-300 dark:text-red-600">:</span>
            <span className="font-medium tracking-wide text-red-600/90 dark:text-red-400">Last Record Updated at</span>
            <span className="text-red-300 dark:text-red-600">:</span>
            <span className="font-semibold tabular-nums tracking-wide">{lastRecordStamp}</span>
          </p>
        </div>
      )}
    </TooltipProvider>
  )
}
