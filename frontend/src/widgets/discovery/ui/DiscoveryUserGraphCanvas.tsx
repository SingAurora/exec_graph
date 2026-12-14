import { useId } from 'react'
import { getAvatarLabel } from '../../../shared/lib/avatar'
import {
  USER_GRAPH_VIEW,
  type PositionedUserGraphEdge,
  type PositionedUserGraphNode,
} from '../lib/user-graph-layout'

type Props = {
  layout: { nodes: PositionedUserGraphNode[]; edges: PositionedUserGraphEdge[] }
  pan: { x: number; y: number }
  zoom: number
  hoveredId: string | null
  hoveredNeighbors?: Set<string>
  failedAvatars: Record<string, boolean>
  onHoverChange: (uuid: string | null) => void
  onSelectNode: (uuid: string) => void
  onAvatarError: (uuid: string) => void
}

/** 用户引用图 SVG 画布：渲染点阵背景、跨图互引弧线、悬停互引次数微标与纯头像节点。 */
export function DiscoveryUserGraphCanvas({
  layout,
  pan,
  zoom,
  hoveredId,
  hoveredNeighbors,
  failedAvatars,
  onHoverChange,
  onSelectNode,
  onAvatarError,
}: Props) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '')

  return (
    <svg
      data-discovery-user-graph-svg
      className="block size-full cursor-grab active:cursor-grabbing"
      viewBox={`0 0 ${USER_GRAPH_VIEW.width} ${USER_GRAPH_VIEW.height}`}
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <pattern id={`${idPrefix}-dots`} width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="var(--line)" fillOpacity="0.55" />
        </pattern>
        {layout.nodes.map((node) => (
          <clipPath key={node.uuid} id={`${idPrefix}-clip-${node.uuid}`}>
            <circle cx={0} cy={0} r={node.r} />
          </clipPath>
        ))}
      </defs>

      <rect
        x={0}
        y={0}
        width={USER_GRAPH_VIEW.width}
        height={USER_GRAPH_VIEW.height}
        fill={`url(#${idPrefix}-dots)`}
      />

      <g transform={`translate(${USER_GRAPH_VIEW.centerX + pan.x}, ${USER_GRAPH_VIEW.centerY + pan.y}) scale(${zoom}) translate(${-USER_GRAPH_VIEW.centerX}, ${-USER_GRAPH_VIEW.centerY})`}>
        <g>
          {layout.edges.map((edge) => {
            const touchesHover = Boolean(
              hoveredId && (edge.fromUserUuid === hoveredId || edge.toUserUuid === hoveredId),
            )
            const strokeOpacity = hoveredId ? (touchesHover ? 0.78 : 0.05) : edge.opacity
            const strokeWidth = touchesHover ? edge.strokeWidth + 0.8 : edge.strokeWidth
            return (
              <path
                key={`${edge.fromUserUuid}-${edge.toUserUuid}`}
                d={`M ${edge.x1} ${edge.y1} Q ${edge.cx} ${edge.cy} ${edge.x2} ${edge.y2}`}
                fill="none"
                stroke={touchesHover ? 'var(--signal)' : 'var(--muted)'}
                strokeOpacity={strokeOpacity}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                className="transition-all duration-200"
              />
            )
          })}
        </g>

        {hoveredId && (
          <g className="pointer-events-none" data-user-graph-edge-badges>
            {layout.edges.map((edge) => {
              if (edge.fromUserUuid !== hoveredId && edge.toUserUuid !== hoveredId) return null
              if (edge.visibleLength < 54) return null
              const labelText = `${edge.interactionCount} 次`
              const pillWidth = Math.max(38, labelText.length * 9 + 14)
              return (
                <g key={`badge-${edge.fromUserUuid}-${edge.toUserUuid}`} transform={`translate(${edge.midX}, ${edge.midY})`}>
                  <rect
                    x={-pillWidth / 2}
                    y={-10}
                    width={pillWidth}
                    height={20}
                    rx={10}
                    fill="var(--surface)"
                    stroke="var(--signal)"
                    strokeOpacity={0.5}
                    strokeWidth={1}
                  />
                  <text
                    x={0}
                    y={0.5}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="var(--signal)"
                    fontSize={10.5}
                    fontWeight={600}
                  >
                    {labelText}
                  </text>
                </g>
              )
            })}
          </g>
        )}

        <g>
          {layout.nodes.map((node) => {
            const isHovered = hoveredId === node.uuid
            const isNeighbor = Boolean(hoveredNeighbors?.has(node.uuid))
            const dimmed = Boolean(hoveredId && !isHovered && !isNeighbor)
            const showImage = Boolean(node.avatar?.trim() && !failedAvatars[node.uuid])
            const isLead = node.tier === 'lead'
            const baseOpacity = node.tier === 'outer' ? 0.78 : 1
            const opacity = dimmed ? 0.2 : isHovered || isNeighbor ? 1 : baseOpacity
            const scale = isHovered ? 1.08 : 1

            return (
              <g
                key={node.uuid}
                data-user-graph-node={node.uuid}
                data-tier={node.tier}
                transform={`translate(${node.x}, ${node.y})`}
                opacity={opacity}
                className="cursor-pointer transition-opacity duration-200"
                onPointerEnter={() => onHoverChange(node.uuid)}
                onPointerLeave={() => onHoverChange(hoveredId === node.uuid ? null : hoveredId)}
                onClick={() => onSelectNode(node.uuid)}
              >
                <g
                  style={{
                    transform: `scale(${scale})`,
                    transformOrigin: '0px 0px',
                    transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  {(isLead || isHovered) && (
                    <circle
                      cx={0}
                      cy={0}
                      r={node.r + (isHovered ? 7 : 5)}
                      fill="var(--signal)"
                      fillOpacity={isHovered ? 0.16 : 0.09}
                    />
                  )}

                  <circle
                    cx={0}
                    cy={0}
                    r={node.r}
                    fill="var(--surface)"
                    stroke={isHovered || isLead ? 'var(--signal)' : node.tier === 'mid' ? 'color-mix(in srgb, var(--signal) 45%, var(--line))' : 'var(--line)'}
                    strokeWidth={isHovered ? 2.4 : isLead ? 2 : 1.3}
                  />

                  {showImage ? (
                    <image
                      href={node.avatar}
                      x={-node.r}
                      y={-node.r}
                      width={node.r * 2}
                      height={node.r * 2}
                      preserveAspectRatio="xMidYMid slice"
                      clipPath={`url(#${idPrefix}-clip-${node.uuid})`}
                      onError={() => onAvatarError(node.uuid)}
                    />
                  ) : (
                    <>
                      <circle
                        cx={0}
                        cy={0}
                        r={Math.max(1, node.r - 1.2)}
                        fill={isLead ? 'var(--signal-soft)' : 'var(--soft)'}
                      />
                      <text
                        x={0}
                        y={1}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={isLead ? 'var(--signal)' : 'var(--ink)'}
                        fontSize={Math.max(11, Math.round(node.r * 0.68))}
                        fontWeight={600}
                      >
                        {getAvatarLabel(node.name)}
                      </text>
                    </>
                  )}
                </g>
              </g>
            )
          })}
        </g>
      </g>
    </svg>
  )
}
