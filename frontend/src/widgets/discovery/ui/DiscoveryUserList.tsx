import { useEffect, useRef } from 'react'
import { Link2, MessageCircle } from 'lucide-react'
import type { DiscoveryUser } from '../../../entities/profile/api/profiles'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { FollowButton } from '../../../features/follow/ui/FollowButton'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import { Avatar } from '../../../shared/ui/Avatar'
import { EmptyState, ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { ListEnd } from '../../../shared/ui/ListEnd'

type Props = {
  users: DiscoveryUser[]
  currentUserUuid?: string
  followingUserUuids?: string[]
  searchQuery?: string
  active: boolean
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
  onSetUserFollow?: (id: string, following: boolean) => boolean | Promise<boolean>
  onOpenExpression?: (graphUuid: string, nodeUuid: string) => void
}

/** 发现页高被引用户列表：以“作者主体 + 被引用影响力 + 高被引代表表达”建立人际发现入口。 */
export function DiscoveryUserList({
  users,
  currentUserUuid,
  followingUserUuids = [],
  searchQuery,
  active,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onSetUserFollow,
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
          const showFollow = Boolean(onSetUserFollow) && user.uuid !== currentUserUuid
          const topExpressions = user.topExpressions ?? []
          return (
            <li key={user.uuid} className="group py-5" data-user-id={user.uuid}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <ProfilePreview profile={user} userUuid={user.uuid} className="inline-flex shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-signal">
                    <Avatar profile={user} size="profile" />
                  </ProfilePreview>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <ProfilePreview profile={user} userUuid={user.uuid} className="min-w-0 rounded-sm hover:text-signal group-hover:text-signal focus-visible:outline-2 focus-visible:outline-signal">
                        <strong className="block truncate text-base font-semibold leading-6 transition-colors"><HighlightedText text={user.name} query={searchQuery} /></strong>
                      </ProfilePreview>
                    </div>
                    <p className={`mt-1 line-clamp-2 text-sm leading-6 transition-colors ${bioSummary ? 'text-copy group-hover:text-ink' : 'text-muted'}`}>
                      {bioSummary ? <HighlightedText text={bioSummary} query={searchQuery} /> : '暂无简介'}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted">
                      <span className={`inline-flex items-center gap-1 whitespace-nowrap ${user.citationCount > 0 ? 'font-medium text-ink' : ''}`} title={`全站被引用 ${user.citationCount} 次`}>
                        <Link2 size={12} />被引用 {user.citationCount} 次
                      </span>
                      {user.citationCount > 0 && (
                        <span className="inline-flex flex-wrap items-center gap-2 whitespace-nowrap">
                          {user.adoptCount > 0 && <span className="text-signal">认可 {user.adoptCount}</span>}
                          {user.doubtCount > 0 && <span className="text-copy">质疑 {user.doubtCount}</span>}
                          {user.rejectCount > 0 && <span className="text-coral">反对 {user.rejectCount}</span>}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 whitespace-nowrap">
                        <MessageCircle size={12} />{user.expressionCount} 条表达
                      </span>
                      {user.recentActionAt && (
                        <time dateTime={user.recentActionAt} title={formatFullPublicationTime(user.recentActionAt)}>
                          最近活跃 {formatPublicationTime(user.recentActionAt)}
                        </time>
                      )}
                    </div>
                  </div>
                </div>
                {showFollow && onSetUserFollow && (
                  <FollowButton
                    kind="user"
                    name={user.name}
                    following={followingUserUuids.includes(user.uuid)}
                    onChange={(next) => onSetUserFollow(user.uuid, next)}
                  />
                )}
              </div>
              {topExpressions.length > 0 && (
                <div className="ml-[62px] mt-2.5 space-y-1 border-l-2 border-line/70 pl-3 max-[520px]:ml-0">
                  {topExpressions.slice(0, 2).map((expr) => {
                    const label = expr.expressionTitle?.trim() || getMarkdownSummary(expr.expressionMarkdown) || '表达'
                    return (
                      <button
                        key={expr.uuid}
                        type="button"
                        onClick={() => onOpenExpression?.(expr.graphUuid, expr.uuid)}
                        className="group/expr flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-sm border-0 bg-transparent px-0 py-0.5 text-left text-xs leading-5 text-muted transition-colors focus-visible:outline-2 focus-visible:outline-signal"
                        title={`查看「${expr.graphTitle}」中的高被引表达：${label}`}
                      >
                        <span className="min-w-0 flex-1 truncate transition-colors group-hover/expr:text-signal">
                          <span className="text-copy">{expr.graphTitle}</span>
                          {' · '}
                          <span className="font-medium text-ink group-hover/expr:text-signal">{label}</span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap">被引用 {expr.citationCount} 次</span>
                      </button>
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
