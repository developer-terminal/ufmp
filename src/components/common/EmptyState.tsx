import { FileQuestion } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { titleCaseText } from '@/utils/titleCase'

interface EmptyStateProps {
  title: string
  description?: string
  actionLabel?: string
  onAction?: () => void
}

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="rounded-full bg-muted p-4 mb-4">
        <FileQuestion className="h-8 w-8 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-semibold">{titleCaseText(title)}</h3>
      {description && <p className="text-sm text-muted-foreground mt-1 max-w-sm">{titleCaseText(description)}</p>}
      {actionLabel && onAction && (
        <Button onClick={onAction} className="mt-4">{actionLabel}</Button>
      )}
    </div>
  )
}
