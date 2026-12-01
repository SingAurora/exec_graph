import { Check } from 'lucide-react'

/** 关注页未读条目的单条标为已读按钮；位于卡片独立交互区，不触发整卡跳转。 */
export function MarkReadButton({ onMarkRead }: { onMarkRead: () => void }) {
  return (
    <button
      className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-transparent bg-transparent px-1.5 text-xs font-medium text-muted transition hover:border-line hover:bg-surface hover:text-signal focus-visible:outline-2 focus-visible:outline-signal"
      type="button"
      title="标为已读"
      onClick={(event) => {
        event.stopPropagation()
        onMarkRead()
      }}
    >
      <Check size={13} />
      <span>已读</span>
    </button>
  )
}
