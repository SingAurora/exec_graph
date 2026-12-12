import { useContext, useState, type ReactNode } from 'react'
import { QueryClientContext, useQuery } from '@tanstack/react-query'
import { ChevronRight, Footprints, Lightbulb, UsersRound } from 'lucide-react'
import { HoverCard } from 'radix-ui'
import type { Graph } from '../model/types'
import { graphKeys, readGraphDetail } from '../api/graphs'
import { defaultGraphBackground } from '../lib/appearance'
import { GraphAvatar } from './GraphAvatar'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import { formatFullPublicationTime } from '../../../shared/lib/date'
import { getPlainMarkdownText } from '../../../shared/lib/markdownSummary'

const creationDateFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
})

type GraphPreviewProps = {
  graph?: Graph
  graphUuid: string
  title?: string
  href?: string
  className?: string
  onOpen?: (graphUuid: string) => void
  children: ReactNode
}

type GraphPreviewCardProps = {
  graph?: Graph
  graphUuid: string
  title?: string
  href?: string
  loading?: boolean
  variant?: 'hover' | 'sidebar'
  participants?: ReactNode
  onOpen?: (graphUuid: string) => void
  onNavigate?: () => void
}

function ConnectedGraphPreviewCard({
  graph: initialGraph,
  graphUuid,
  title,
  href,
  onOpen,
  onNavigate,
}: Omit<GraphPreviewCardProps, 'loading'>) {
  const { data, isLoading } = useQuery({
    queryKey: graphKeys.preview(graphUuid),
    queryFn: ({ signal }) => readGraphDetail(graphUuid, signal),
    enabled: Boolean(graphUuid) && !initialGraph,
    staleTime: 60_000,
  })
  return (
    <GraphPreviewCard
      graph={initialGraph ?? data}
      graphUuid={graphUuid}
      title={title}
      href={href}
      loading={!initialGraph && isLoading}
      onOpen={onOpen}
      onNavigate={onNavigate}
    />
  )
}

/** 鼠标悬浮展示轻量引文图资料卡，点击引文图名称或头像直接进入引文图详情。 */
export function GraphPreview({
  graph,
  graphUuid,
  title,
  href,
  className = '',
  onOpen,
  children,
}: GraphPreviewProps) {
  const [open, setOpen] = useState(false)
  const queryClient = useContext(QueryClientContext)
  const graphHref = href ?? '#graph?graphUuid=' + encodeURIComponent(graphUuid)

  return (
    <HoverCard.Root open={open} onOpenChange={setOpen} openDelay={350} closeDelay={200}>
      <HoverCard.Trigger asChild>
        {onOpen ? (
          <button
            type="button"
            className={className}
            onClick={(event) => {
              event.stopPropagation()
              setOpen(false)
              onOpen(graphUuid)
            }}
          >
            {children}
          </button>
        ) : (
          <a
            href={graphHref}
            className={className}
            onClick={(event) => {
              event.stopPropagation()
              setOpen(false)
            }}
          >
            {children}
          </a>
        )}
      </HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content
          className="pointer-events-auto z-[90] max-h-[calc(100dvh-24px)] w-72 max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-lg border border-line bg-surface text-ink shadow-app outline-none"
          sideOffset={8}
          collisionPadding={12}
          align="start"
        >
          {queryClient ? (
            <ConnectedGraphPreviewCard
              graph={graph}
              graphUuid={graphUuid}
              title={title}
              href={graphHref}
              onOpen={onOpen}
              onNavigate={() => setOpen(false)}
            />
          ) : (
            <GraphPreviewCard
              graph={graph}
              graphUuid={graphUuid}
              title={title}
              href={graphHref}
              onOpen={onOpen}
              onNavigate={() => setOpen(false)}
            />
          )}
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  )
}

/** 引文图资料卡核心视图：悬浮预览与引文图详情左下角侧栏共用同一套结构。 */
export function GraphPreviewCard({
  graph,
  graphUuid,
  title,
  href,
  loading = false,
  variant = 'hover',
  participants,
  onOpen,
  onNavigate,
}: GraphPreviewCardProps) {
  const [failedCover, setFailedCover] = useState<string>()
  const isSidebar = variant === 'sidebar'
  const displayTitle = graph?.title || title || '引文图'
  const graphHref = href ?? '#graph?graphUuid=' + encodeURIComponent(graphUuid)
  const coverUrl = graph?.backgroundImage?.trim()
  const coverSource = coverUrl && coverUrl !== failedCover ? coverUrl : defaultGraphBackground
  const description = graph?.description?.trim() ?? ''
  const descriptionMarkdown = graph?.descriptionMarkdown ?? false
  const participantCount = graph ? (graph.participantCount ?? graph.participantUuids.length) : undefined
  const expressionCount = graph?.expressionCount
  const actionCount = graph?.actionCount
  const hasStats = participantCount !== undefined || expressionCount !== undefined || actionCount !== undefined
  const createdAt = graph?.createdAt?.trim() ?? ''
  const creationDate = createdAt ? new Date(createdAt) : null
  const creationDateLabel = creationDate && !Number.isNaN(creationDate.getTime())
    ? creationDateFormatter.format(creationDate)
    : createdAt

  const statItems = [
    participantCount !== undefined
      ? { key: 'participants', tooltip: `${participantCount} 人参与`, count: participantCount, Icon: UsersRound }
      : null,
    expressionCount !== undefined
      ? { key: 'expressions', tooltip: `${expressionCount} 条观点`, count: expressionCount, Icon: Lightbulb }
      : null,
    actionCount !== undefined
      ? { key: 'actions', tooltip: `${actionCount} 条行动`, count: actionCount, Icon: Footprints }
      : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null)

  const handleOpen = (event: { preventDefault: () => void; stopPropagation: () => void }) => {
    event.stopPropagation()
    onNavigate?.()
    if (onOpen) {
      event.preventDefault()
      onOpen(graphUuid)
    }
  }

  const headerBody = (
    <>
      <div className="flex items-end justify-between gap-2">
        <span className="relative -mt-6 inline-flex rounded-[15px] border-[3px] border-surface bg-surface">
          <GraphAvatar graph={{ title: displayTitle, avatar: graph?.avatar }} size="card" />
        </span>
        {!isSidebar && (
          <span className="mb-0.5 inline-flex items-center gap-0.5 text-[11px] font-medium text-muted/70 transition-colors group-hover:text-signal">
            详情
            <ChevronRight size={13} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5" />
          </span>
        )}
      </div>
      <span className={`mt-2 block truncate font-semibold text-ink ${isSidebar ? 'text-sm' : 'text-base transition-colors group-hover:text-signal'}`}>
        {displayTitle}
      </span>
    </>
  )

  return (
    <section className="overflow-hidden">
      <div className={`relative overflow-hidden bg-soft ${isSidebar ? 'h-14' : 'h-16'}`}>
        {coverSource !== failedCover && (
          <img
            className="absolute inset-0 size-full object-cover dark:brightness-90"
            src={coverSource}
            alt=""
            onError={() => setFailedCover(coverSource)}
          />
        )}
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/15 via-transparent to-transparent dark:from-black/30" />
      </div>
      <div className={isSidebar ? 'px-3.5 pb-3.5' : 'px-4 pb-4'}>
        {isSidebar ? (
          <div>{headerBody}</div>
        ) : (
          <a
            href={graphHref}
            title={`查看引文图：${displayTitle}`}
            onClick={handleOpen}
            className="group block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
          >
            {headerBody}
          </a>
        )}
        {hasStats && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs leading-5 text-muted">
            {statItems.map(({ key, tooltip, count, Icon }) => (
              <Tooltip key={key} content={tooltip}>
                <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={tooltip}>
                  <Icon size={12} strokeWidth={1.8} />
                  {count}
                </span>
              </Tooltip>
            ))}
          </div>
        )}
        {loading && !graph && (
          <div className="mt-2.5 grid gap-1.5">
            <span className="block h-3 w-full rounded bg-soft" />
            <span className="block h-3 w-3/4 rounded bg-soft" />
          </div>
        )}
        {description && (
          <div className="mt-2.5 text-xs leading-[1.7] text-copy break-words">
            {descriptionMarkdown ? (
              <div className={isSidebar ? undefined : 'max-h-28 overflow-hidden'}>
                <MarkdownContent markdown={description} showImageCaptions={false} allowLinks={false} imageVariant="compact" />
              </div>
            ) : (
              <p className={`${isSidebar ? '' : 'line-clamp-3 '}whitespace-pre-wrap`}>{getPlainMarkdownText(description)}</p>
            )}
          </div>
        )}
        {participants}
        {createdAt && (
          <p className="mt-2.5 border-t border-line/70 pt-2 text-[11px] leading-5 text-muted">
            创建于 <time dateTime={createdAt} title={formatFullPublicationTime(createdAt)}>{creationDateLabel}</time>
          </p>
        )}
      </div>
    </section>
  )
}
