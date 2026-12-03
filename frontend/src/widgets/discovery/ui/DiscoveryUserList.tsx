import { useEffect, useRef } from 'react'
import { Footprints, Link2, MessageCircle } from 'lucide-react'
import type { DiscoveryUser } from '../../../entities/profile/api/profiles'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import { Avatar } from '../../../shared/ui/Avatar'
import { EmptyState, ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'

type Props = {
  users: DiscoveryUser[]
  searchQuery?: string
  active: boolean
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
  onOpenExpression?: (graphUuid: string, nodeUuid: string) => void
}

/** 发现页作者名录：左侧圆头像与昵称，右侧平衡排列“表达、行动、被引用”三个图标统计，下方轻底色展示最多 2 条代表表达。 */
export function DiscoveryUserList({
  users,
  searchQuery,
  active,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onOpenExpression,
}: Props) {
  const endRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => observeListEnd(endRef.current, active && hasMore && !loadingMore && Boolean(onLoadMore), () => {
    onLoadMore?.()
  }), [active, hasMore, loadingMore, onLoadMore])

  if (!users.length) {
    return (
      searchQuery?.trim()
        ? <EmptyState compact title="没有找到匹配的用户" description="换个关键词试试" />
        : <ListEmptyState />
    )
  }

  return (
    <div className="min-w-0">
      <ul className="divide-y divide-line/60">
        {users.map((user) => {
          const bioSummary = getMarkdownSummary(user.bio)
          const topExpressions = user.topExpressions ?? []
          return (
            <li key={user.uuid} className="py-5" data-user-id={user.uuid}>
              <div className={`flex min-w-0 gap-3.5 ${bioSummary ? 'items-start' : 'items-center'}`}>
                <ProfilePreview profile={user} userUuid={user.uuid} className="inline-flex shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-signal">
                  <Avatar profile={user} size="medium" shape="circle" />
                </ProfilePreview>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <ProfilePreview profile={user} userUuid={user.uuid} className="min-w-0 rounded-sm hover:text-signal focus-visible:outline-2 focus-visible:outline-signal">
                        <strong className="block truncate text-base font-semibold leading-6 transition-colors"><HighlightedText text={user.name} query={searchQuery} /></strong>
                      </ProfilePreview>
                      {user.recentActionAt && (
                        <time className="text-xs leading-5 text-muted" dateTime={user.recentActionAt} title={`最近活跃 ${formatFullPublicationTime(user.recentActionAt)}`}>
                          {formatPublicationTime(user.recentActionAt)}
                        </time>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-3.5 text-xs leading-5 text-muted">
                      <Tooltip content={`${user.expressionCount} 条表达`}>
                        <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${user.expressionCount} 条表达`}>
                          <MessageCircle size={12} />{user.expressionCount}
                        </span>
                      </Tooltip>
                      <Tooltip content={`${user.actionCount} 条行动`}>
                        <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${user.actionCount} 条行动`}>
                          <Footprints size={12} />{user.actionCount}
                        </span>
                      </Tooltip>
                      <Tooltip content={`${user.citationCount} 次被引用`}>
                        <span className={`inline-flex items-center gap-1 whitespace-nowrap tabular-nums ${user.citationCount > 0 ? 'font-medium text-ink' : ''}`} data-tooltip={`${user.citationCount} 次被引用`}>
                          <Link2 size={12} />{user.citationCount}
                        </span>
                      </Tooltip>
                    </div>
                  </div>
                  {bioSummary && (
                    <p className="mt-1 line-clamp-2 text-sm leading-6 text-copy">
                      <HighlightedText text={bioSummary} query={searchQuery} />
                    </p>
                  )}
                </div>
              </div>
              {topExpressions.length > 0 && (
                <div className="ml-[54px] mt-2.5 divide-y divide-line/40 rounded-lg bg-soft/60 px-3 py-1 max-[520px]:ml-0">
                  {topExpressions.slice(0, 2).map((expr) => {
                    const label = expr.expressionTitle?.trim() || getMarkdownSummary(expr.expressionMarkdown) || '表达'
                    return (
                      <div key={expr.uuid} className="flex min-w-0 items-center gap-3 py-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenExpression?.(expr.graphUuid, expr.uuid)}
                          className="min-w-0 flex-1 cursor-pointer truncate rounded-sm border-0 bg-transparent px-0 text-left text-xs font-medium leading-5 text-ink transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-signal"
                          title={`查看高被引表达：${label}`}
                        >
                          {label}
                        </button>
                        <Tooltip content={`${expr.citationCount} 次被引用`}>
                          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs leading-5 text-muted tabular-nums" data-tooltip={`${expr.citationCount} 次被引用`}>
                            <Link2 size={11} />{expr.citationCount}
                          </span>
                        </Tooltip>
                      </div>
                    )
                  })}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <ListEnd ref={endRef} hasMore={hasMore} className="py-7" />
    </div>
  )
}
