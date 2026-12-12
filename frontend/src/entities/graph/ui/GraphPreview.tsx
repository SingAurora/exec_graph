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
import { getPlainMarkdownText } from '../../../shared/lib/markdownSummary'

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

/** 引文图悬浮卡片内容：头图、圆角方形头像、名称、统计与紧凑简介。 */
export function GraphPreviewCard({
  graph,
  graphUuid,
  title,
  href,
  loading = false,
  onOpen,
  onNavigate,
}: GraphPreviewCardProps) {
  const [failedCover, setFailedCover] = useState<string>()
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

  return (
    <section className="overflow-hidden">
      <div className="relative h-16 overflow-hidden bg-soft">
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
      <div className="px-4 pb-4">
        <a
          href={graphHref}
          title={`查看引文图：${displayTitle}`}
          onClick={handleOpen}
          className="group block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          <div className="flex items-end justify-between gap-2">
            <span className="relative -mt-6 inline-flex rounded-[15px] border-[3px] border-surface bg-surface">
              <GraphAvatar graph={{ title: displayTitle, avatar: graph?.avatar }} size="card" />
            </span>
            <span className="mb-0.5 inline-flex items-center gap-0.5 text-[11px] font-medium text-muted/70 transition-colors group-hover:text-signal">
              详情
              <ChevronRight size={13} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
          <span className="mt-2 block truncate text-base font-semibold text-ink transition-colors group-hover:text-signal">
            {displayTitle}
          </span>
        </a>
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
              <div className="max-h-28 overflow-hidden">
                <MarkdownContent markdown={description} showImageCaptions={false} allowLinks={false} imageVariant="compact" />
              </div>
            ) : (
              <p className="line-clamp-3 whitespace-pre-wrap">{getPlainMarkdownText(description)}</p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
