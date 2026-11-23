import { useMemo, useState } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck, MessageCircle } from 'lucide-react'
import { readNotifications, readAllNotifications, setNotificationRead, type NotificationView } from '../../../entities/notification/api/notifications'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { Avatar } from '../../../shared/ui/Avatar'

type Props = { active: boolean; graphs: { uuid: string; title: string }[]; onOpenNotification: (graphUuid: string, nodeUuid: string) => void }

/** 关注通知：新表达和约定回应，已读状态独立保存。 */
export function NotificationList({ active, graphs, onOpenNotification }: Props) {
  const client = useQueryClient()
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const query = useInfiniteQuery({ queryKey: ['notifications', filter], queryFn: ({ pageParam, signal }) => readNotifications(filter, pageParam, signal), initialPageParam: 1, getNextPageParam: (last) => last.page * last.pageSize < last.total ? last.page + 1 : undefined, enabled: active })
  const mark = useMutation({ mutationFn: ({ uuid, read }: { uuid: string; read: boolean }) => setNotificationRead(uuid, read), onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }) })
  const readAll = useMutation({ mutationFn: readAllNotifications, onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }) })
  const graphTitles = useMemo(() => new Map(graphs.map((graph) => [graph.uuid, graph.title])), [graphs])
  const items = query.data?.pages.flatMap((page) => page.items) ?? []
  const page = query.data?.pages[0]
  const open = (item: NotificationView) => {
    if (!item.read) mark.mutate({ uuid: item.uuid, read: true })
    onOpenNotification(item.graphUuid, item.nodeUuid)
  }
  return (
    <section className="pt-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><Bell size={16} className="text-muted"/><h3 className="text-sm font-semibold">通知</h3>{page?.unreadCount ? <span className="rounded-full bg-signal-soft px-2 py-0.5 text-[11px] tabular-nums text-signal">{page?.unreadCount}</span> : null}</div>
        <div className="flex items-center gap-3"><div className="flex rounded-md border border-line bg-surface p-0.5"><button className={`rounded px-2.5 py-1 text-xs ${filter === 'all' ? 'bg-soft font-medium text-ink' : 'text-muted'}`} type="button" onClick={() => setFilter('all')}>全部</button><button className={`rounded px-2.5 py-1 text-xs ${filter === 'unread' ? 'bg-soft font-medium text-ink' : 'text-muted'}`} type="button" onClick={() => setFilter('unread')}>未读</button></div><button className="text-button text-xs" type="button" disabled={readAll.isPending || !page?.unreadCount} onClick={() => readAll.mutate()}><CheckCheck size={14}/>全部已读</button></div>
      </div>
      {query.isLoading ? <p className="py-6 text-sm text-muted">正在读取通知…</p>
        : query.isError ? <p className="py-6 text-sm text-coral">{query.error instanceof Error ? query.error.message : '通知加载失败'}</p>
          : !items.length ? <div className="py-12 text-center text-sm text-muted">暂无{filter === 'unread' ? '未读' : ''}通知</div>
            : <div className="grid gap-1">
              {items.map((item) => <button key={item.uuid} className={`group flex w-full items-start gap-3 rounded-md px-3 py-3 text-left transition hover:bg-soft ${item.read ? '' : 'bg-signal-soft/30'}`} type="button" onClick={() => open(item)}>
                <Avatar profile={item.actor} label={item.actor?.name ?? '用'} size="small" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted"><strong className="text-[13px] font-medium text-ink">{item.actor?.name ?? '用户'}</strong><span>{item.type === 'agreement_reply' ? '回应了约定' : '发布了新表达'}</span>{!item.read && <span className="size-1.5 rounded-full bg-signal"/>}<time className="ml-auto" dateTime={item.createdAt} title={formatFullPublicationTime(item.createdAt)}>{formatPublicationTime(item.createdAt)}</time></span>
                  <span className="mt-1 block truncate text-sm font-medium text-ink group-hover:text-signal">{item.title}</span>
                  {item.excerpt && <span className="mt-1 line-clamp-2 block text-xs leading-5 text-muted">{item.excerpt}</span>}
                  <span className="mt-1 flex items-center gap-1.5 text-[11px] text-muted"><MessageCircle size={12}/>{graphTitles.get(item.graphUuid) ?? '行动图'}{item.sourceNodeUuid ? ' · 约定回应' : ''}</span>
                </span>
              </button>)}
            </div>}
      {query.hasNextPage && <button className="quiet-button mt-4" type="button" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>{query.isFetchingNextPage ? '加载中…' : '加载更多'}</button>}
    </section>
  )
}
