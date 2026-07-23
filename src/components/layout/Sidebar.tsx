import { Link, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronsLeft, ChevronsRight, X } from 'lucide-react'
import { cn } from '@/utils/cn'
import { getNavIcon } from '@/utils/icons'
import { APP_NAME } from '@/constants'
import { useApp } from '@/context/AppContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

interface SidebarProps {
  navItems: { title: string; href: string; icon: string; badge?: number }[]
  roleLabel: string
}

export function Sidebar({ navItems, roleLabel }: SidebarProps) {
  const location = useLocation()
  const { sidebarOpen, setSidebarOpen, sidebarCollapsed, setSidebarCollapsed } = useApp()

  const isItemActive = (href: string) => {
    const isActive =
      location.pathname === href ||
      (href !== '/student' && href !== '/admin' && href !== '/super-admin' && location.pathname.startsWith(href))
    const isExact = location.pathname === href
    return href === '/student' || href === '/admin' || href === '/super-admin' ? isExact : isActive
  }

  const navLinks = (compact: boolean) =>
    navItems.map((item) => {
      const Icon = getNavIcon(item.icon)
      const active = isItemActive(item.href)
      const link = (
        <Link
          key={item.href}
          to={item.href}
          onClick={() => setSidebarOpen(false)}
          className={cn(
            'flex items-center rounded-lg text-sm font-medium transition-all',
            compact ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2',
            active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
          )}
        >
          <Icon className="h-4 w-4 shrink-0" />
          {!compact && <span className="flex-1 truncate">{item.title}</span>}
          {!compact && item.badge ? (
            <Badge variant="destructive" className="h-5 min-w-5 px-1.5">
              {item.badge}
            </Badge>
          ) : null}
        </Link>
      )

      if (!compact) return link

      return (
        <Tooltip key={item.href} delayDuration={0}>
          <TooltipTrigger asChild>{link}</TooltipTrigger>
          <TooltipContent side="right">{item.title}</TooltipContent>
        </Tooltip>
      )
    })

  const desktopContent = (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-12 items-center border-b', sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3')}>
        <img src="/logio.png" alt="UFM Logo" className="h-7 w-auto object-contain shrink-0" />
        {!sidebarCollapsed && (
          <div className="min-w-0 flex-1">
            <p className="font-bold text-xs tracking-tight truncate">{APP_NAME}</p>
            <p className="text-[10px] text-muted-foreground truncate">{roleLabel}</p>
          </div>
        )}
      </div>
      <TooltipProvider>
        <nav className={cn('flex-1 space-y-0.5 overflow-y-auto scrollbar-thin', sidebarCollapsed ? 'p-2' : 'p-3')}>
          {navLinks(sidebarCollapsed)}
        </nav>
      </TooltipProvider>
      <div className={cn('border-t', sidebarCollapsed ? 'p-2' : 'p-3')}>
        <Button
          variant="ghost"
          size="sm"
          className={cn('w-full h-8', sidebarCollapsed ? 'px-0' : 'justify-start gap-2')}
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? <ChevronsRight className="h-4 w-4" /> : (
            <>
              <ChevronsLeft className="h-4 w-4" />
              <span className="text-xs">Collapse</span>
            </>
          )}
        </Button>
      </div>
    </div>
  )

  const mobileContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-12 items-center gap-2.5 border-b px-3">
        <img src="/logio.png" alt="UFM Logo" className="h-7 w-auto object-contain shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-xs tracking-tight">{APP_NAME}</p>
          <p className="text-[10px] text-muted-foreground">{roleLabel}</p>
        </div>
        <button className="lg:hidden" onClick={() => setSidebarOpen(false)}>
          <X className="h-5 w-5" />
        </button>
      </div>
      <nav className="flex-1 space-y-0.5 p-3 overflow-y-auto">{navLinks(false)}</nav>
    </div>
  )

  return (
    <>
      <aside
        className={cn(
          'hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 border-r bg-card/50 backdrop-blur-xl z-40 transition-[width] duration-200',
          sidebarCollapsed ? 'lg:w-14' : 'lg:w-56',
        )}
      >
        {desktopContent}
      </aside>
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/50 lg:hidden"
              onClick={() => setSidebarOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 25 }}
              className="fixed inset-y-0 left-0 z-50 w-56 border-r bg-card lg:hidden"
            >
              {mobileContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
