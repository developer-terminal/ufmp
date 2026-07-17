import { Link, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X, GraduationCap } from 'lucide-react'
import { cn } from '@/utils/cn'
import { getNavIcon } from '@/utils/icons'
import { APP_NAME } from '@/constants'
import { useApp } from '@/context/AppContext'
import { Badge } from '@/components/ui/badge'

interface SidebarProps {
  navItems: { title: string; href: string; icon: string; badge?: number }[]
  roleLabel: string
}

export function Sidebar({ navItems, roleLabel }: SidebarProps) {
  const location = useLocation()
  const { sidebarOpen, setSidebarOpen } = useApp()

  const content = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-3 border-b px-6">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <GraduationCap className="h-5 w-5" />
        </div>
        <div>
          <p className="font-semibold text-sm">{APP_NAME}</p>
          <p className="text-xs text-muted-foreground">{roleLabel}</p>
        </div>
        <button className="ml-auto lg:hidden" onClick={() => setSidebarOpen(false)}>
          <X className="h-5 w-5" />
        </button>
      </div>
      <nav className="flex-1 space-y-1 p-4 overflow-y-auto scrollbar-thin">
        {navItems.map((item) => {
          const Icon = getNavIcon(item.icon)
          const isActive = location.pathname === item.href || (item.href !== '/student' && item.href !== '/admin' && item.href !== '/super-admin' && location.pathname.startsWith(item.href))
          const isExact = location.pathname === item.href
          const active = item.href === '/student' || item.href === '/admin' || item.href === '/super-admin' ? isExact : isActive

          return (
            <Link
              key={item.href}
              to={item.href}
              onClick={() => setSidebarOpen(false)}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all',
                active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{item.title}</span>
              {item.badge && <Badge variant="destructive" className="h-5 min-w-5 px-1.5">{item.badge}</Badge>}
            </Link>
          )
        })}
      </nav>
      <div className="border-t p-4">
        <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">Enterprise Portal</p>
          <p className="mt-1">Scalable for 200,000+ students</p>
        </div>
      </div>
    </div>
  )

  return (
    <>
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r bg-card/50 backdrop-blur-xl">
        {content}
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
              className="fixed inset-y-0 left-0 z-50 w-64 border-r bg-card lg:hidden"
            >
              {content}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
