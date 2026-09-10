import { motion } from 'framer-motion'
import { APP_NAME, APP_LOGO } from '@/constants'

export function LoadingScreen() {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background">
      <motion.img
        src={APP_LOGO}
        alt={`${APP_NAME} Logo`}
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="h-16 w-auto object-contain"
      />
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
        className="mt-6 h-8 w-8 rounded-full border-4 border-primary border-t-transparent"
      />
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="mt-4 text-sm text-muted-foreground"
      >
        Loading {APP_NAME}...
      </motion.p>
    </div>
  )
}
