import { useMemo, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { ArrowUpRight, Clock, Lightbulb, Link2, Maximize2, UsersRound, X } from 'lucide-react'
import { Popover } from 'radix-ui'
import { discoveryUserKeys, readDiscoveryUsers, type DiscoveryUser, type DiscoveryUserSort } from '../../../entities/profile/api/profiles'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { UserSortFilter } from '../../../entities/profile/ui/UserSortFilter'
import { DiscoverySearch } from '../../../features/search-discovery/ui/DiscoverySearch'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { firstLevelPageCache } from '../../../shared/lib/query-cache'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { Avatar } from '../../../shared/ui/Avatar'
import { ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'

type Props = {
  items: DiscoveryUser[]
  active?: boolean
  remote?: boolean
}

const SIDEBAR_LIMIT = 3

/** 右侧栏「最多引用的用户」模块：收起态展示累计被引用最多的前 3 位作者，点击「全部」弹框搜索、排序并浏览全站用户。 */
export function RecentUsersAside({ items, active = true, remote = false }: Props) {
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [submittedKeyword, setSubmittedKeyword] = useState('')
  const [sort, setSort] = useState<DiscoveryUserSort>('citations')

  const recentQuery = useInfiniteQuery({
    queryKey: discoveryUserKeys.list('', 'citations'),
    queryFn: ({ pageParam, signal }) => readDiscoveryUsers(pageParam, { sort: 'citations', signal }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: remote && active,
    ...firstLevelPageCache,
  })

  const useCustomPanel = Boolean(submittedKeyword) || sort !== 'citations'
  const panelQuery = useInfiniteQuery({
    queryKey: discoveryUserKeys.list(submittedKeyword, sort),
    queryFn: ({ pageParam, signal }) => readDiscoveryUsers(pageParam, {
      keyword: submittedKeyword || undefined,
      sort,
      signal,
    }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: remote && active && open && useCustomPanel,
  })

  const recentItems = useMemo(() => {
    if (!remote) {
      return [...items].sort((a, b) => b.citationCount - a.citationCount || b.expressionCount - a.expressionCount)
    }
    return [...new Map((recentQuery.data?.pages ?? []).flatMap((p) => p.items).map((u) => [u.uuid, u])).values()]
  }, [remote, items, recentQuery.data?.pages])

  const panelItems = useMemo(() => {
    if (remote) {
      const source = useCustomPanel ? panelQuery.data?.pages : recentQuery.data?.pages
      return [...new Map((source ?? []).flatMap((p) => p.items).map((u) => [u.uuid, u])).values()]
    }
    const lower = submittedKeyword.toLowerCase()
    const filtered = lower
      ? items.filter((user) => user.name.toLowerCase().includes(lower) || (user.bio ?? '').toLowerCase().includes(lower))
      : [...items]
    if (sort === 'citations') return filtered.sort((a, b) => b.citationCount - a.citationCount || b.expressionCount - a.expressionCount)
    if (sort === 'recent') return filtered.sort((a, b) => Date.parse(b.recentActionAt ?? '') - Date.parse(a.recentActionAt ?? ''))
    return filtered
  }, [remote, useCustomPanel, panelQuery.data?.pages, recentQuery.data?.pages, items, submittedKeyword, sort])

  const totalCount = remote ? (recentQuery.data?.pages[0]?.total ?? recentItems.length) : items.length
  const loadingSidebar = remote && recentQuery.isLoading
  const panelLoading = remote && (useCustomPanel ? panelQuery.isLoading : recentQuery.isLoading)
  const panelHasMore = remote && (useCustomPanel ? Boolean(panelQuery.hasNextPage) : Boolean(recentQuery.hasNextPage))
  const panelLoadingMore = remote && (useCustomPanel ? panelQuery.isFetchingNextPage : recentQuery.isFetchingNextPage)

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) {
      setKeyword('')
      setSubmittedKeyword('')
      setSort('citations')
    }
  }

  const ignoreSelectOutside = (event: { target: EventTarget | null; preventDefault: () => void }) => {
    if (event.target instanceof Element && event.target.closest('[data-select-content]')) {
      event.preventDefault()
    }
  }

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-line/80 bg-surface p-4">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold tracking-[.01em] text-ink">
          <UsersRound size={15} className="shrink-0 text-muted" />
          最多引用的用户
        </h2>
        {(totalCount > 0 || remote) && (
          <Popover.Root open={open} onOpenChange={handleOpenChange}>
            <Popover.Trigger asChild>
              <button
                type="button"
                title="展开查看全部用户"
                className="inline-flex cursor-pointer items-center gap-1 rounded-sm border-0 bg-transparent px-1 py-0.5 text-xs font-medium text-muted transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
              >
                <span>全部</span>
                <Maximize2 size={11} />
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                side="bottom"
                align="end"
                sideOffset={8}
                collisionPadding={16}
                onPointerDownOutside={ignoreSelectOutside}
                onInteractOutside={ignoreSelectOutside}
                className="z-50 flex max-h-[min(78vh,620px)] w-[min(460px,calc(100vw-32px))] flex-col overflow-hidden rounded-xl border border-line bg-paper shadow-[0_16px_44px_-12px_rgba(15,23,42,0.18)] outline-none"
              >
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
                  <h3 className="text-sm font-semibold text-ink">用户</h3>
                  <button
                    type="button"
                    title="收起"
                    onClick={() => handleOpenChange(false)}
                    className="inline-grid size-7 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted transition-colors hover:bg-soft hover:text-ink"
                  >
                    <X size={15} />
                  </button>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line/70 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <DiscoverySearch
                      label="用户"
                      placeholder="搜索用户昵称或简介"
                      value={keyword}
                      onChange={setKeyword}
                      onSubmit={() => setSubmittedKeyword(keyword.trim())}
                      onClear={() => { setKeyword(''); setSubmittedKeyword('') }}
                    />
                  </div>
                  <UserSortFilter value={sort} onChange={setSort} />
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain thin-scroll px-4 py-2">
                  {panelLoading ? (
                    <ListSkeleton rows={4} compact className="py-2" />
                  ) : panelItems.length ? (
                    <div className="divide-y divide-line/60">
                      {panelItems.map((user) => {
                        const bio = getMarkdownSummary(user.bio)
                        const excerpt = bio ? (submittedKeyword ? getSearchExcerpt(bio, submittedKeyword) : bio) : ''
                        return (
                          <a
                            key={user.uuid}
                            href={`#profile?userUuid=${encodeURIComponent(user.uuid)}`}
                            onClick={() => handleOpenChange(false)}
                            className="group block py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <Avatar profile={user} size="compact" shape="circle" />
                              <strong className="min-w-0 flex-1 truncate text-sm font-semibold leading-5 text-ink transition-colors group-hover:text-signal">
                                <HighlightedText text={user.name} query={submittedKeyword} />
                              </strong>
                              <ArrowUpRight size={14} className="shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
                            </span>
                            {excerpt && (
                              <span className="mt-1.5 line-clamp-2 text-xs leading-5 text-copy transition-colors group-hover:text-ink">
                                <HighlightedText text={excerpt} query={submittedKeyword} />
                              </span>
                            )}
                            <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-4 text-muted">
                              <Tooltip content={`${user.expressionCount} 条观点`}>
                                <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${user.expressionCount} 条观点`}>
                                  <Lightbulb size={11} />{user.expressionCount}
                                </span>
                              </Tooltip>
                              <Tooltip content={`累计被引用 ${user.citationCount} 次`}>
                                <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`累计被引用 ${user.citationCount} 次`}>
                                  <Link2 size={11} />{user.citationCount}
                                </span>
                              </Tooltip>
                              {user.recentActionAt && (
                                <Tooltip content={`最近活跃：${formatFullPublicationTime(user.recentActionAt)}`}>
                                  <span
                                    className="ml-auto inline-flex items-center gap-1 whitespace-nowrap"
                                    data-tooltip={`最近活跃：${formatFullPublicationTime(user.recentActionAt)}`}
                                  >
                                    <Clock size={11} />
                                    <time dateTime={user.recentActionAt}>{formatPublicationTime(user.recentActionAt)}</time>
                                  </span>
                                </Tooltip>
                              )}
                            </span>
                          </a>
                        )
                      })}
                    </div>
                  ) : (
                    <ListEmptyState compact />
                  )}
                  {panelHasMore && (
                    <div className="py-3 text-center">
                      <button
                        type="button"
                        disabled={panelLoadingMore}
                        onClick={() => {
                          if (useCustomPanel) void panelQuery.fetchNextPage()
                          else void recentQuery.fetchNextPage()
                        }}
                        className="quiet-button text-xs"
                      >
                        {panelLoadingMore ? '加载中…' : '加载更多'}
                      </button>
                    </div>
                  )}
                </div>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
      </div>

      {loadingSidebar ? (
        <ListSkeleton rows={SIDEBAR_LIMIT} compact className="mt-3" />
      ) : recentItems.length ? (
        <div className="-mx-2.5 mt-3 flex min-w-0 flex-col gap-1">
          {recentItems.slice(0, SIDEBAR_LIMIT).map((user) => {
            const bio = getMarkdownSummary(user.bio)
            const previewStats = { expressions: user.expressionCount, actions: user.actionCount, citations: user.citationCount }
            const profileHref = `#profile?userUuid=${encodeURIComponent(user.uuid)}`
            return (
              <div
                key={user.uuid}
                className="group relative isolate flex w-full min-w-0 items-start gap-3 overflow-hidden rounded-lg px-2.5 py-2.5 transition-colors hover:bg-soft/80"
              >
                <a
                  href={profileHref}
                  title={`查看 ${user.name} 的主页`}
                  className="absolute inset-0 z-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                />
                <ProfilePreview
                  profile={user}
                  userUuid={user.uuid}
                  href={profileHref}
                  stats={previewStats}
                  className="relative z-10 mt-0.5 inline-flex shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                >
                  <Avatar profile={user} size="compact" shape="circle" />
                </ProfilePreview>
                <div className="pointer-events-none relative min-w-0 flex-1 overflow-hidden">
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <ProfilePreview
                      profile={user}
                      userUuid={user.uuid}
                      href={profileHref}
                      stats={previewStats}
                      className="pointer-events-auto relative z-10 min-w-0 truncate rounded-sm text-sm font-semibold leading-5 text-ink transition-colors hover:text-signal group-hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                    >
                      {user.name}
                    </ProfilePreview>
                    <Tooltip content={`累计被引用 ${user.citationCount} 次`}>
                      <span
                        className="pointer-events-auto relative z-10 inline-flex shrink-0 items-center gap-1 rounded-full bg-soft px-2 py-0.5 text-[11px] font-medium whitespace-nowrap tabular-nums text-muted"
                        data-tooltip={`累计被引用 ${user.citationCount} 次`}
                      >
                        <Link2 size={11} />
                        {user.citationCount}
                      </span>
                    </Tooltip>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-[1.6] wrap-break-word text-copy transition-colors group-hover:text-ink">
                    {bio || '暂无简介'}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <ListEmptyState compact />
      )}
    </section>
  )
}
