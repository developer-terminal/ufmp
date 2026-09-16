import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronsLeft, ChevronsRight, ChevronDown, X } from 'lucide-react'
import { cn } from '@/utils/cn'
import { getNavIcon } from '@/utils/icons'
import { APP_NAME, APP_LOGO, type NavItem } from '@/constants'
import { titleCaseText } from '@/utils/titleCase'
import { useApp } from '@/context/AppContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

interface SidebarProps {
  navItems: NavItem[]
  roleLabel: string
}

export function Sidebar({ navItems, roleLabel }: SidebarProps) {
  const location = useLocation()
  const { sidebarOpen, setSidebarOpen, sidebarCollapsed, setSidebarCollapsed } = useApp()
  const [expandedHrefs, setExpandedHrefs] = useState<string[]>([])

  const allHrefs = navItems.flatMap((item) => [
    item.href,
    ...(item.children?.map((child) => child.href) || []),
  ])

  const isItemActive = (href: string) => {
    const roots = ['/student', '/admin', '/super-admin', '/audit', '/university']
    const pathname = location.pathname
    if (roots.includes(href)) return pathname === href
    if (pathname === href) return true
    if (!pathname.startsWith(`${href}/`)) return false
    // Prefer the longest matching nav href so /students/add does not keep /students active
    const longerMatch = allHrefs.some(
      (other) => other !== href && other.length > href.length && (pathname === other || pathname.startsWith(`${other}/`)),
    )
    return !longerMatch
  }

  const isGroupActive = (item: NavItem) => {
    if (isItemActive(item.href)) return true
    return Boolean(item.children?.some((child) => isItemActive(child.href)))
  }

  useEffect(() => {
    const openParents = navItems
      .filter((item) => item.children?.some((child) => isItemActive(child.href)))
      .map((item) => item.href)
    if (openParents.length === 0) return
    setExpandedHrefs((prev) => Array.from(new Set([...prev, ...openParents])))
  }, [location.pathname, navItems])

  const toggleExpanded = (href: string) => {
    setExpandedHrefs((prev) => (
      prev.includes(href) ? prev.filter((item) => item !== href) : [...prev, href]
    ))
  }

  const renderLink = (
    item: { title: string; href: string; icon: string; badge?: number },
    compact: boolean,
    options?: { nested?: boolean },
  ) => {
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
          options?.nested && !compact && 'pl-9 py-1.5 text-[13px]',
          active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
        )}
      >
        <Icon className={cn('shrink-0', options?.nested && !compact ? 'h-3.5 w-3.5' : 'h-4 w-4')} />
        {!compact && <span className="flex-1 leading-snug">{titleCaseText(item.title)}</span>}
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
        <TooltipContent side="right">{titleCaseText(item.title)}</TooltipContent>
      </Tooltip>
    )
  }

  const renderNavItem = (item: NavItem, compact: boolean) => {
    if (!item.children?.length) {
      return renderLink(item, compact)
    }

    const expanded = expandedHrefs.includes(item.href)
    const groupActive = isGroupActive(item)
    const Icon = getNavIcon(item.icon)

    if (compact) {
      return (
        <div key={item.href} className="space-y-0.5">
          {renderLink(item, true)}
        </div>
      )
    }

    return (
      <div key={item.href} className="space-y-0.5">
        <div
          className={cn(
            'flex items-center rounded-lg text-sm font-medium transition-all',
            groupActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
          )}
        >
          <Link
            to={item.href}
            onClick={() => {
              setExpandedHrefs((prev) => (
                prev.includes(item.href) ? prev : [...prev, item.href]
              ))
              setSidebarOpen(false)
            }}
            className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2"
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1 leading-snug">{titleCaseText(item.title)}</span>
          </Link>
          <button
            type="button"
            aria-label={expanded ? titleCaseText(`Collapse ${item.title}`) : titleCaseText(`Expand ${item.title}`)}
            aria-expanded={expanded}
            className="mr-1 rounded-md p-1.5 hover:bg-accent"
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              toggleExpanded(item.href)
            }}
          >
            <ChevronDown className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')} />
          </button>
        </div>
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden space-y-0.5"
            >
              {item.children.map((child) => renderLink(child, false, { nested: true }))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    )
  }

  const navLinks = (compact: boolean) => navItems.map((item) => renderNavItem(item, compact))

  const desktopContent = (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-12 items-center border-b', sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3')}>
        <img src={APP_LOGO} alt={`${APP_NAME} Logo`} className="h-8 w-auto max-w-full object-contain shrink-0" />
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
        <img src={APP_LOGO} alt={`${APP_NAME} Logo`} className="h-8 w-auto max-w-full object-contain shrink-0" />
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
          sidebarCollapsed ? 'lg:w-14' : 'lg:w-72',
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
              className="fixed inset-y-0 left-0 z-50 w-72 border-r bg-card lg:hidden"
            >
              {mobileContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
