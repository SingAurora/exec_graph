import { Lightbulb, Link2 } from 'lucide-react'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { Avatar } from '../../../shared/ui/Avatar'
import { USER_GRAPH_VIEW, type PositionedUserGraphNode } from '../lib/user-graph-layout'

export type HoveredPeerConnection = {
  uuid: string
  name: string
  count: number
}

type Props = {
  hoveredNode?: PositionedUserGraphNode
  connections: HoveredPeerConnection[]
}

/** 用户引用图底部智能避让资料卡：节点位于左半画布时停靠右下角，右半画布时停靠左下角；未悬停时展示交互提示。 */
export function DiscoveryUserGraphHoverCard({ hoveredNode, connections }: Props) {
  const cardOnRight = Boolean(hoveredNode && hoveredNode.x < USER_GRAPH_VIEW.centerX)
  const bioSummary = hoveredNode?.bio ? getMarkdownSummary(hoveredNode.bio) : ''

  return (
    <div
      className={`pointer-events-none absolute bottom-3.5 max-w-[320px] ${cardOnRight ? 'right-3.5' : 'left-3.5'}`}
    >
      {hoveredNode ? (
        <div
          data-user-graph-hover-card
          data-card-side={cardOnRight ? 'right' : 'left'}
          className="grid gap-2 rounded-xl border border-line bg-surface/95 px-3.5 py-3 shadow-lg backdrop-blur-xs"
        >
          <div className="flex items-center gap-2.5">
            <Avatar profile={{ name: hoveredNode.name, avatar: hoveredNode.avatar }} size="compact" shape="circle" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{hoveredNode.name}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1 font-medium text-signal">
                  <Link2 size={11} />
                  被他人引用 {hoveredNode.citationCount} 次
                </span>
                <span className="inline-flex items-center gap-1">
                  <Lightbulb size={11} />
                  观点 {hoveredNode.expressionCount}
                </span>
              </div>
            </div>
          </div>
          {bioSummary && (
            <p className="line-clamp-2 text-xs leading-5 text-copy">{bioSummary}</p>
          )}
          {connections.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
              <span className="shrink-0">互引：</span>
              {connections.map((peer) => (
                <span
                  key={peer.uuid}
                  className="inline-flex items-center gap-1 rounded-full border border-line/80 bg-paper px-2 py-0 text-[10px] leading-4 text-copy"
                >
                  <span className="max-w-[72px] truncate">{peer.name}</span>
                  <span className="tabular-nums font-medium text-signal">{peer.count}</span>
                </span>
              ))}
            </div>
          )}
          {hoveredNode.topExpressionTitle && (
            <p className="truncate rounded-md bg-soft/75 px-2 py-1 text-[11px] text-muted">
              代表观点：<span className="text-ink">{hoveredNode.topExpressionTitle}</span>
            </p>
          )}
          <p className="text-[11px] text-signal">点击头像前往 TA 的主页 →</p>
        </div>
      ) : (
        <div className="rounded-lg border border-line/70 bg-surface/90 px-3 py-1.5 text-[11px] text-muted backdrop-blur-xs">
          头像越大表示被他人引用越多 · 悬停查看资料与互引 · 双击空白复位
        </div>
      )}
    </div>
  )
}
