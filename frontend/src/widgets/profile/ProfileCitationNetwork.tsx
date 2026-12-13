import { useId, useMemo, useState } from 'react'
import type { ProfileCitationNetwork } from '../../entities/profile/api/profiles'
import type { UserProfile } from '../../entities/profile/model/types'
import { getAvatarLabel } from '../../shared/lib/avatar'
import { EmptyState } from '../../shared/ui/empty-state/EmptyState'
import { CITATION_NETWORK_VIEW, layoutCitationPeers } from './citation-network-layout'

type ProfileCitationNetworkProps = {
  profile: UserProfile
  self?: boolean
  network?: ProfileCitationNetwork
  loading?: boolean
}

const {
  width: VIEW_WIDTH,
  height: VIEW_HEIGHT,
  centerX: CENTER_X,
  centerY: CENTER_Y,
  centerRadius: CENTER_RADIUS,
  innerOrbit: INNER_ORBIT,
  outerOrbit: OUTER_ORBIT,
  ellipseX: ELLIPSE_X,
  ellipseY: ELLIPSE_Y,
} = CITATION_NETWORK_VIEW

function truncateLabel(name: string): string {
  const chars = [...name.trim()]
  return chars.length > 7 ? `${chars.slice(0, 6).join('')}…` : chars.join('')
}

/** 个人主页跨图引用关系展示：无方向、无立场三色、无跳转，仅通过距离、大小与线宽深浅体现互动强弱。 */
export function ProfileCitationNetwork({ profile, self = true, network, loading = false }: ProfileCitationNetworkProps) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({})

  const peers = useMemo(() => network?.peers ?? [], [network?.peers])
  const positioned = useMemo(() => layoutCitationPeers(peers), [peers])
  const hoveredPeer = hoveredId ? positioned.find((peer) => peer.uuid === hoveredId) : undefined
  const totalPeers = network?.totalPeers ?? peers.length
  const totalInteractions = network?.totalInteractions ?? peers.reduce((sum, peer) => sum + peer.interactionCount, 0)

  if (!self && !positioned.length) return null

  const markAvatarFailed = (key: string) => {
    setFailedAvatars((current) => (current[key] ? current : { ...current, [key]: true }))
  }

  const centerAvatar = profile.avatar?.trim()
  const showCenterImage = Boolean(centerAvatar && !failedAvatars[profile.uuid])

  return (
    <section className="border-b border-line py-5">
      <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">引用关系</h3>
        {!loading && totalPeers > 0 && (
          <span className="text-xs text-muted">
            与 {totalPeers} 位作者产生 {totalInteractions} 次引用互动
          </span>
        )}
      </div>

      {loading ? (
        <div className="grid h-[300px] place-items-center rounded-xl border border-line bg-surface">
          <span className="text-xs text-muted">正在加载引用关系…</span>
        </div>
      ) : !positioned.length ? (
        <div className="rounded-xl border border-line bg-surface/60 py-6">
          <EmptyState compact title="暂无引用互动" description="发表观点并引用他人观点，或观点被他人引用后，关系图会呈现在这里。" />
        </div>
      ) : (
        <div className="relative h-[320px] overflow-hidden rounded-xl border border-line bg-surface">
          <svg
            className="block size-full select-none"
            viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
            onPointerLeave={() => setHoveredId(null)}
          >
            <defs>
              <clipPath id={`${idPrefix}-center`}>
                <circle cx={0} cy={0} r={CENTER_RADIUS} />
              </clipPath>
              {positioned.map((peer) => (
                <clipPath key={peer.uuid} id={`${idPrefix}-peer-${peer.uuid}`}>
                  <circle cx={0} cy={0} r={peer.r} />
                </clipPath>
              ))}
            </defs>

            {/* 同心虚线轨道：强化内圈高频、外圈弱连接的引力层次 */}
            {[INNER_ORBIT, OUTER_ORBIT].map((orbit) => (
              <ellipse
                key={orbit}
                cx={CENTER_X}
                cy={CENTER_Y}
                rx={orbit * ELLIPSE_X}
                ry={orbit * ELLIPSE_Y}
                fill="none"
                stroke="var(--line)"
                strokeWidth={1}
                strokeDasharray="3 5"
                opacity={0.7}
              />
            ))}

            {/* 无方向互动连线与次数轻标 */}
            {positioned.map((peer) => {
              const isFocused = !hoveredId || hoveredId === peer.uuid
              const isHot = hoveredId === peer.uuid
              const opacity = isHot ? 0.96 : isFocused ? peer.lineOpacity : 0.1
              const strokeWidth = isHot ? peer.strokeWidth + 1 : peer.strokeWidth
              const strokeColor = peer.weight > 0.22 || isHot ? 'var(--signal)' : 'var(--muted)'

              const dx = peer.x - CENTER_X
              const dy = peer.y - CENTER_Y
              const dist = Math.hypot(dx, dy) || 1
              const ux = dx / dist
              const uy = dy / dist
              const x1 = CENTER_X + ux * (CENTER_RADIUS + 4)
              const y1 = CENTER_Y + uy * (CENTER_RADIUS + 4)
              const x2 = peer.x - ux * (peer.r + 3)
              const y2 = peer.y - uy * (peer.r + 3)
              const lx = x1 + (x2 - x1) * 0.56
              const ly = y1 + (y2 - y1) * 0.56
              const showBadge = peer.interactionCount >= 2 || isHot

              return (
                <g
                  key={`edge-${peer.uuid}`}
                  data-peer-edge={peer.uuid}
                  onPointerEnter={() => setHoveredId(peer.uuid)}
                >
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={14} />
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    opacity={opacity}
                    style={{ transition: 'opacity 180ms ease, stroke-width 180ms ease' }}
                  />
                  {showBadge && (
                    <g
                      transform={`translate(${lx.toFixed(1)}, ${ly.toFixed(1)})`}
                      opacity={isFocused ? 1 : 0.16}
                      style={{ transition: 'opacity 180ms ease' }}
                    >
                      <rect
                        x={-11}
                        y={-9}
                        width={22}
                        height={18}
                        rx={9}
                        fill={isHot ? 'var(--signal)' : 'var(--surface)'}
                        stroke={isHot || peer.weight > 0.35 ? 'var(--signal)' : 'var(--line)'}
                        strokeWidth={1}
                      />
                      <text
                        y={0.5}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={isHot ? 'var(--on-signal)' : peer.weight > 0.35 ? 'var(--signal)' : 'var(--muted)'}
                        fontSize={11}
                        fontWeight={600}
                      >
                        {peer.interactionCount}
                      </text>
                    </g>
                  )}
                </g>
              )
            })}

            {/* 对端用户节点 */}
            {positioned.map((peer) => {
              const isFocused = !hoveredId || hoveredId === peer.uuid
              const isHot = hoveredId === peer.uuid
              const strongPeer = peer.weight >= 0.55
              const peerAvatar = peer.avatar?.trim()
              const showPeerImage = Boolean(peerAvatar && !failedAvatars[peer.uuid])

              return (
                <g
                  key={peer.uuid}
                  data-peer-node={peer.uuid}
                  transform={`translate(${peer.x.toFixed(1)}, ${peer.y.toFixed(1)})`}
                  opacity={isFocused ? 1 : 0.25}
                  style={{ transition: 'opacity 180ms ease' }}
                  onPointerEnter={() => setHoveredId(peer.uuid)}
                >
                  {(isHot || peer.weight >= 0.75) && (
                    <circle r={peer.r + 5} fill="var(--signal)" opacity={isHot ? 0.18 : 0.08} />
                  )}
                  <circle
                    r={peer.r}
                    fill={isHot || strongPeer ? 'var(--signal-soft)' : 'var(--avatar-bg)'}
                  />
                  {showPeerImage ? (
                    <image
                      href={peerAvatar}
                      x={-peer.r}
                      y={-peer.r}
                      width={peer.r * 2}
                      height={peer.r * 2}
                      preserveAspectRatio="xMidYMid slice"
                      clipPath={`url(#${idPrefix}-peer-${peer.uuid})`}
                      onError={() => markAvatarFailed(peer.uuid)}
                    />
                  ) : (
                    <text
                      y={0.5}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isHot || strongPeer ? 'var(--signal)' : 'var(--avatar-fg)'}
                      fontSize={peer.r >= 20 ? 14 : 12}
                      fontWeight={700}
                    >
                      {getAvatarLabel(peer.name)}
                    </text>
                  )}
                  <circle
                    r={peer.r}
                    fill="none"
                    stroke={isHot || strongPeer ? 'var(--signal)' : 'var(--line)'}
                    strokeWidth={isHot ? 2.5 : strongPeer ? 1.8 : 1.3}
                  />
                  <text
                    y={peer.r + 14}
                    textAnchor="middle"
                    fill={isHot ? 'var(--signal)' : strongPeer ? 'var(--ink)' : 'var(--copy)'}
                    fontSize={12}
                    fontWeight={isHot || strongPeer ? 600 : 500}
                  >
                    {truncateLabel(peer.name)}
                  </text>
                </g>
              )
            })}

            {/* 中心主页用户节点 */}
            <g transform={`translate(${CENTER_X}, ${CENTER_Y})`} data-center-node={profile.uuid}>
              <circle r={CENTER_RADIUS + 8} fill="var(--signal)" opacity={0.12} />
              <circle r={CENTER_RADIUS} fill="var(--signal-soft)" />
              {showCenterImage ? (
                <image
                  href={centerAvatar}
                  x={-CENTER_RADIUS}
                  y={-CENTER_RADIUS}
                  width={CENTER_RADIUS * 2}
                  height={CENTER_RADIUS * 2}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#${idPrefix}-center)`}
                  onError={() => markAvatarFailed(profile.uuid)}
                />
              ) : (
                <text
                  y={0.5}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="var(--signal)"
                  fontSize={16}
                  fontWeight={700}
                >
                  {getAvatarLabel(profile.name)}
                </text>
              )}
              <circle r={CENTER_RADIUS} fill="none" stroke="var(--signal)" strokeWidth={2.5} />
              <text y={CENTER_RADIUS + 15} textAnchor="middle" fill="var(--ink)" fontSize={12} fontWeight={600}>
                {truncateLabel(profile.name)}
              </text>
            </g>
          </svg>

          {hoveredPeer && (
            <div className="pointer-events-none absolute bottom-3 left-3.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-copy shadow-app">
              <strong className="font-semibold text-ink">{hoveredPeer.name}</strong>
              {' · '}共有 <strong className="font-semibold tabular-nums text-signal">{hoveredPeer.interactionCount}</strong> 次引用互动
            </div>
          )}
        </div>
      )}
    </section>
  )
}
