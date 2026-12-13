import { ArrowUpRight, Footprints, Lightbulb } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { ActionDocumentMode, ActionNode } from '../../entities/action/model/types'
import { getNodeCode } from '../../entities/action/lib/node-code'
import type { Graph } from '../../entities/graph/model/types'
import { GraphContextLink } from '../../entities/graph/ui/GraphContextLink'
import { formatFullPublicationTime, formatTimelineStamp } from '../../shared/lib/date'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'
import { Tooltip } from '../../shared/ui/tooltip/Tooltip'

/** 个人主页时间线条目：左侧独立时间标尺、中间进度节点、右侧行动标题与摘要，悬浮三点同步点亮。 */
export function ProfileTimelineItem({
  node,
  graph,
  self = false,
  first = false,
  revealState,
  delayMs = 0,
  onOpenNode,
  onOpenGraph,
}: {
  node: ActionNode
  graph?: Graph
  self?: boolean
  first?: boolean
  revealState?: 'pending' | 'visible'
  delayMs?: number
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenGraph?: (id: string) => void
}) {
  const explicitTitle = node.title?.trim() || ''
  const summary = getMarkdownSummary(node.objectiveMarkdown ?? node.markdown)
  const heading = explicitTitle || summary || `行动 ${getNodeCode(node)}`
  const body = explicitTitle && summary && summary !== explicitTitle ? summary : ''
  const stamp = formatTimelineStamp(node.createdAt)
  const fullTime = formatFullPublicationTime(node.createdAt)

  const handleOpen = () => {
    if (!node.graphUuid) {
      const params = new URLSearchParams({ actionUuid: node.uuid })
      if (self) params.set('from', 'my')
      else if (node.authorUuid) params.set('fromUser', node.authorUuid)
      window.location.hash = 'action?' + params.toString()
      return
    }
    onOpenNode(node, 'objective')
  }

  return (
    <article
      className="profile-timeline-item group relative min-w-0 pb-4 pl-[126px] last:pb-0 max-[640px]:pl-10"
      data-timeline-node={node.uuid}
      data-reveal={revealState}
      style={{ '--timeline-delay': `${delayMs}ms` } as CSSProperties}
    >
      {/* 桌面端左侧独立时间标尺列（右对齐紧贴进度轴） */}
      <time
        className="profile-timeline-date absolute left-0 top-1.5 w-[76px] cursor-text text-right max-[640px]:hidden"
        dateTime={node.createdAt}
        title={fullTime}
      >
        <span className={`block truncate text-xs font-semibold leading-5 tabular-nums transition-colors duration-200 ${first ? 'text-signal' : 'text-ink/85 group-hover:text-signal'}`}>
          {stamp.date}
        </span>
        {stamp.time && (
          <span className="block text-[11px] leading-4 tabular-nums text-muted transition-colors duration-200 group-hover:text-signal/80">
            {stamp.time}
          </span>
        )}
      </time>

      {/* 中间进度轴节点圆点 */}
      <span className="profile-timeline-dot absolute left-[88px] top-2.5 z-10 flex size-6 items-center justify-center rounded-full border border-signal/25 bg-surface text-signal transition-all duration-200 group-hover:scale-110 group-hover:border-signal group-hover:bg-signal group-hover:text-on-signal group-hover:shadow-[0_0_0_4px_var(--signal-soft)] max-[640px]:left-0">
        {first && (
          <span className="profile-timeline-pulse pointer-events-none absolute inset-0 rounded-full border border-signal/60" />
        )}
        <Footprints size={12} strokeWidth={1.9} />
      </span>

      {/* 右侧行动卡片 */}
      <div className="profile-timeline-card relative rounded-lg px-3 py-2 transition-all duration-200 ease-out group-hover:translate-x-[3px] group-hover:bg-soft/65">
        <button
          className="absolute inset-0 z-0 cursor-pointer rounded-lg border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
          type="button"
          onClick={handleOpen}
          title={`查看行动：${heading}`}
        />
        <div className="pointer-events-none relative">
          {/* 窄屏回退：日期置于标题上方 */}
          <time
            className="mb-1 hidden items-center gap-1.5 text-[11px] font-medium tabular-nums text-signal max-[640px]:inline-flex"
            dateTime={node.createdAt}
            title={fullTime}
          >
            <span>{stamp.date}</span>
            {stamp.time && <span className="font-normal text-muted">{stamp.time}</span>}
          </time>
          <div className="flex items-start justify-between gap-2">
            <h4 className="min-w-0 flex-1 truncate text-sm font-semibold leading-6 text-ink transition-colors group-hover:text-signal">
              {heading}
            </h4>
            <ArrowUpRight
              size={14}
              className="mt-1 shrink-0 -translate-x-1 text-muted opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:text-signal group-hover:opacity-100"
            />
          </div>
          {body && (
            <p className="mt-1 line-clamp-2 text-xs leading-[1.7] text-copy transition-colors group-hover:text-ink/85">
              {body}
            </p>
          )}
          {(node.expressionCount !== undefined || (graph && onOpenGraph)) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] leading-5 text-muted">
              {node.expressionCount !== undefined && (
                <Tooltip content={`支撑 ${node.expressionCount} 条观点`}>
                  <span
                    className="pointer-events-auto relative z-10 inline-flex items-center gap-1 whitespace-nowrap tabular-nums"
                    data-tooltip={`支撑 ${node.expressionCount} 条观点`}
                  >
                    <Lightbulb size={11} />
                    {node.expressionCount}
                  </span>
                </Tooltip>
              )}
              {graph && onOpenGraph && (
                <span className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center">
                  <GraphContextLink id={graph.uuid} title={graph.title} onOpen={onOpenGraph} />
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  )
}
