import { motion, AnimatePresence } from 'framer-motion'
import { X, CheckCircle, AlertCircle, Info, AlertTriangle } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { cn } from '@/utils/cn'
import { titleCaseText } from '@/utils/titleCase'

const icons = {
  default: Info,
  success: CheckCircle,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
}

const colors = {
  default: 'border-border',
  success: 'border-emerald-500/50',
  error: 'border-red-500/50',
  warning: 'border-amber-500/50',
  info: 'border-blue-500/50',
}

export function ToastContainer() {
  const { toasts, removeToast } = useApp()

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm">
      <AnimatePresence>
        {toasts.map((toast) => {
          const Icon = icons[toast.variant ?? 'default']
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 50, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 50, scale: 0.95 }}
              className={cn('glass rounded-xl border p-4 shadow-lg', colors[toast.variant ?? 'default'])}
            >
              <div className="flex gap-3">
                <Icon className="h-5 w-5 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{titleCaseText(toast.title)}</p>
                  {toast.description && <p className="text-xs text-muted-foreground mt-0.5">{titleCaseText(toast.description)}</p>}
                </div>
                <button onClick={() => removeToast(toast.id)} className="text-muted-foreground hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
