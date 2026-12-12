import type { ProfileCitationPeer } from '../../entities/profile/api/profiles'

export type PositionedCitationPeer = ProfileCitationPeer & {
  weight: number
  x: number
  y: number
  r: number
  strokeWidth: number
  lineOpacity: number
}

export const CITATION_NETWORK_VIEW = {
  width: 640,
  height: 320,
  centerX: 320,
  centerY: 158,
  centerRadius: 26,
  innerOrbit: 100,
  outerOrbit: 144,
  ellipseX: 1.48,
  ellipseY: 0.84,
} as const

/** 将按互动次数降序排列的对端用户交错分布到椭圆四周，避免高频节点挤在一侧。 */
export function layoutCitationPeers(peers: ProfileCitationPeer[]): PositionedCitationPeer[] {
  if (!peers.length) return []
  const maxCount = Math.max(...peers.map((peer) => peer.interactionCount), 1)
  const count = peers.length
  const step = (Math.PI * 2) / count
  const slotOrder: number[] = []
  for (let i = 0; i < count; i++) {
    const slot = i % 2 === 0 ? Math.floor(i / 2) : Math.floor((count + i) / 2) % count
    if (!slotOrder.includes(slot)) slotOrder.push(slot)
  }
  for (let i = 0; i < count; i++) {
    if (!slotOrder.includes(i)) slotOrder.push(i)
  }

  return peers.map((peer, index) => {
    const weight = maxCount <= 1
      ? 0.55
      : Math.log1p(Math.max(0, peer.interactionCount - 1)) / Math.log1p(maxCount - 1)
    const angle = -Math.PI * 0.84 + slotOrder[index] * step
    const baseDist = CITATION_NETWORK_VIEW.outerOrbit - weight * (CITATION_NETWORK_VIEW.outerOrbit - CITATION_NETWORK_VIEW.innerOrbit)
    const x = CITATION_NETWORK_VIEW.centerX + Math.cos(angle) * baseDist * CITATION_NETWORK_VIEW.ellipseX
    const y = CITATION_NETWORK_VIEW.centerY + Math.sin(angle) * baseDist * CITATION_NETWORK_VIEW.ellipseY
    const r = 14 + weight * 9.5
    const strokeWidth = 1.1 + weight * 3.4
    const lineOpacity = 0.24 + weight * 0.56
    return { ...peer, weight, x, y, r, strokeWidth, lineOpacity }
  })
}
