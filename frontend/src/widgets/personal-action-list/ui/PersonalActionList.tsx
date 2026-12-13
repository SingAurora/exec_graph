import { Lightbulb } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { PersonalActionView } from '../../../entities/personal-action/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { RecordThumbnails } from '../../../shared/ui/RecordThumbnails'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'

type Props = {
  items: PersonalActionView[]
  self?: boolean
  searchQuery?: string
  active?: boolean
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
  onOpenAction?: (action: PersonalActionView) => void
}

/** 个人行动库公开列表：仅展示行动内容与支撑指标，点击条目进入独立行动详情页查看或编辑。 */
export function PersonalActionList({
  items,
  self = false,
  searchQuery,
  active = true,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onOpenAction,
}: Props) {
  const endRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => observeListEnd(
    endRef.current,
    active && Boolean(onLoadMore) && hasMore && !loadingMore,
    () => { onLoadMore?.() },
  ), [active, hasMore, loadingMore, onLoadMore])

  const openAction = (action: PersonalActionView) => {
    if (onOpenAction) {
      onOpenAction(action)
      return
    }
    const params = new URLSearchParams({ actionUuid: action.uuid })
    if (self) params.set('from', 'my')
    else if (action.authorUuid) params.set('fromUser', action.authorUuid)
    window.location.hash = 'action?' + params.toString()
  }

  if (!items.length) {
    return searchQuery?.trim() ? (
      <EmptyState compact title="没有找到匹配的行动" description="换个关键词试试" />
    ) : (
      <EmptyState
        title={self ? '你的行动库还没有记录' : '还没有公开的行动记录'}
        description={self ? '点击上方「记录行动」沉淀真实做过的事，写观点时可随时复用为依据。' : undefined}
      />
    )
  }

  return (
    <div className="min-w-0">
      <section className="divide-y divide-line/60">
        {items.map((action) => {
          const summary = getMarkdownSummary(action.markdown)
          const excerpt = searchQuery ? getSearchExcerpt(summary, searchQuery) : summary
          return (
            <article key={action.uuid} className="group relative isolate min-w-0 py-5" data-personal-action-id={action.uuid}>
              <button
                type="button"
                title="查看行动详情"
                onClick={() => openAction(action)}
                className="absolute inset-x-0 inset-y-1 z-0 w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal"
              />
              <div className="pointer-events-none relative">
                {action.title && (
                  <h3 className="truncate text-base font-semibold leading-6 text-ink transition-colors group-hover:text-signal">
                    <HighlightedText text={action.title} query={searchQuery} />
                  </h3>
                )}
                <p className={`${action.title ? 'mt-1.5' : ''} line-clamp-3 text-sm leading-[1.8] text-copy`}>
                  <HighlightedText text={excerpt} query={searchQuery} />
                </p>
                <RecordThumbnails images={action.images} />
                <footer className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs leading-5 text-muted">
                  <time className="pointer-events-auto relative z-10 cursor-text" dateTime={action.createdAt} title={formatFullPublicationTime(action.createdAt)}>
                    {formatPublicationTime(action.createdAt)}
                  </time>
                  <Tooltip content={`被 ${action.expressionCount} 条观点用作依据`}>
                    <span
                      className="pointer-events-auto relative z-10 inline-flex items-center gap-1 whitespace-nowrap tabular-nums"
                      data-tooltip={`被 ${action.expressionCount} 条观点用作依据`}
                    >
                      <Lightbulb size={12} />
                      支撑 {action.expressionCount} 条观点
                    </span>
                  </Tooltip>
                </footer>
              </div>
            </article>
          )
        })}
      </section>
      {onLoadMore && <ListEnd ref={endRef} hasMore={hasMore} className="py-7" />}
    </div>
  )
}
