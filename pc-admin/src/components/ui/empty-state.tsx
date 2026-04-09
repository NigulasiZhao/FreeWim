import { cn } from '@/lib/utils'
import { LucideIcon, Inbox, Search, FileX } from 'lucide-react'

interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center py-12 px-4', className)}>
      <div className="rounded-full bg-muted p-4 mb-4">
        <Icon className="w-8 h-8 text-muted-foreground opacity-50" />
      </div>
      <h3 className="text-lg font-semibold text-foreground mb-1">{title}</h3>
      {description && (
        <p className="text-sm text-muted-foreground text-center max-w-sm mb-4">
          {description}
        </p>
      )}
      {action}
    </div>
  )
}

export function NoData({ className }: { className?: string }) {
  return (
    <EmptyState
      icon={Inbox}
      title="暂无数据"
      description="当前没有数据，请尝试调整筛选条件"
      className={className}
    />
  )
}

export function NoResults({ className }: { className?: string }) {
  return (
    <EmptyState
      icon={Search}
      title="未找到结果"
      description="没有找到匹配的数据，请检查搜索条件"
      className={className}
    />
  )
}
