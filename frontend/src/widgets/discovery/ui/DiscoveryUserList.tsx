import { useEffect, useRef } from 'react'
import { Check, Link2, MessageCircle } from 'lucide-react'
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

function buildAdoptTooltip(user: DiscoveryUser, adoptRate: number): string {
  const details = [
    user.adoptCount > 0 ? `认可 ${user.adoptCount}` : '',
    user.doubtCount > 0 ? `质疑 ${user.doubtCount}` : '',
    user.rejectCount > 0 ? `反对 ${user.rejectCount}` : '',
  ].filter(Boolean)
  return details.length > 0 ? `认可率 ${adoptRate}%（${details.join(' · ')}）` : `认可率 ${adoptRate}%`
}

/** 发现页高被引用户列表：以“作者主体 + 被引用影响力与认可率 + 高被引代表表达”建立人际发现入口。 */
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
          const adoptRate = user.citationCount > 0 ? Math.round((user.adoptCount / user.citationCount) * 100) : 0
          const adoptTooltip = user.citationCount > 0 ? buildAdoptTooltip(user, adoptRate) : ''
          return (
            <li key={user.uuid} className="py-5" data-user-id={user.uuid}>
              <div className="flex min-w-0 items-start gap-3.5">
                <ProfilePreview profile={user} userUuid={user.uuid} className="inline-flex shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-signal">
                  <Avatar profile={user} size="profile" />
                </ProfilePreview>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <ProfilePreview profile={user} userUuid={user.uuid} className="min-w-0 rounded-sm hover:text-signal focus-visible:outline-2 focus-visible:outline-signal">
                      <strong className="block truncate text-base font-semibold leading-6 transition-colors"><HighlightedText text={user.name} query={searchQuery} /></strong>
                    </ProfilePreview>
                  </div>
                  <p className={`mt-1 line-clamp-2 text-sm leading-6 ${bioSummary ? 'text-copy' : 'text-muted'}`}>
                    {bioSummary ? <HighlightedText text={bioSummary} query={searchQuery} /> : '暂无简介'}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs leading-5 text-muted">
                    <Tooltip content={`${user.citationCount} 次被引用`}>
                      <span className={`inline-flex items-center gap-1 whitespace-nowrap tabular-nums ${user.citationCount > 0 ? 'font-medium text-ink' : ''}`} data-tooltip={`${user.citationCount} 次被引用`}>
                        <Link2 size={12} />{user.citationCount}
                      </span>
                    </Tooltip>
                    {user.citationCount > 0 && (
                      <Tooltip content={adoptTooltip}>
                        <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium tabular-nums text-adopt" data-tooltip={adoptTooltip}>
                          <Check size={12} />{adoptRate}%
                        </span>
                      </Tooltip>
                    )}
                    <Tooltip content={`${user.expressionCount} 条表达`}>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${user.expressionCount} 条表达`}>
                        <MessageCircle size={12} />{user.expressionCount}
                      </span>
                    </Tooltip>
                    {user.recentActionAt && (
                      <time dateTime={user.recentActionAt} title={formatFullPublicationTime(user.recentActionAt)}>
                        最近活跃 {formatPublicationTime(user.recentActionAt)}
                      </time>
                    )}
                  </div>
                </div>
              </div>
              {topExpressions.length > 0 && (
                <div className="ml-[62px] mt-2.5 space-y-1 border-l-2 border-line/70 pl-3 max-[520px]:ml-0">
                  {topExpressions.slice(0, 2).map((expr) => {
                    const label = expr.expressionTitle?.trim() || getMarkdownSummary(expr.expressionMarkdown) || '表达'
                    return (
                      <div key={expr.uuid} className="flex min-w-0 items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenExpression?.(expr.graphUuid, expr.uuid)}
                          className="group/expr flex min-w-0 flex-1 cursor-pointer items-center rounded-sm border-0 bg-transparent px-0 py-0.5 text-left text-xs leading-5 transition-colors focus-visible:outline-2 focus-visible:outline-signal"
                          title={`查看「${expr.graphTitle}」中的高被引表达：${label}`}
                        >
                          <span className="min-w-0 flex-1 truncate transition-colors group-hover/expr:text-signal">
                            <span className="text-copy">{expr.graphTitle}</span>
                            {' · '}
                            <span className="font-medium text-ink group-hover/expr:text-signal">{label}</span>
                          </span>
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
