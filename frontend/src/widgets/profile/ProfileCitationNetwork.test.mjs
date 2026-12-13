import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { layoutCitationPeers } from './citation-network-layout.ts'
import { ProfileCitationNetwork } from './ProfileCitationNetwork.tsx'

const owner = {
  uuid: 'user-qiao',
  name: '乔',
  avatar: '',
  backgroundImage: '',
  bio: '',
  gender: 'unknown',
}

const sampleNetwork = {
  totalPeers: 3,
  totalInteractions: 14,
  peers: [
    { uuid: 'user-1', name: '林舟', avatar: '', interactionCount: 9 },
    { uuid: 'user-2', name: '陈默', avatar: 'https://example.com/chenmo.png', interactionCount: 4 },
    { uuid: 'user-3', name: '安然', avatar: '', interactionCount: 1 },
  ],
}

describe('ProfileCitationNetwork', () => {
  test('encodes higher interaction counts with closer distance, larger radius, and thicker edges', () => {
    const positioned = layoutCitationPeers(sampleNetwork.peers)
    const [top, mid, low] = positioned

    const dist = (peer) => Math.hypot(peer.x - 320, peer.y - 158)
    expect(top.r).toBeGreaterThan(mid.r)
    expect(mid.r).toBeGreaterThan(low.r)
    expect(top.strokeWidth).toBeGreaterThan(mid.strokeWidth)
    expect(mid.strokeWidth).toBeGreaterThan(low.strokeWidth)
    expect(top.lineOpacity).toBeGreaterThan(low.lineOpacity)
    expect(dist(top)).toBeLessThan(dist(low))
  })

  test('renders pure showcase graph without links, stance markers, arrows, or aria attributes', () => {
    const html = renderToStaticMarkup(createElement(ProfileCitationNetwork, {
      profile: owner,
      network: sampleNetwork,
    }))

    expect(html).toContain('引用关系')
    expect(html).toContain('与 3 位作者产生 14 次引用互动')
    expect(html).toContain('林舟')
    expect(html).toContain('陈默')
    expect(html).toContain('安然')
    expect(html).toContain('https://example.com/chenmo.png')
    expect(html).not.toContain('<a ')
    expect(html).not.toContain('marker-end')
    expect(html).not.toContain('采纳')
    expect(html).not.toContain('质疑')
    expect(html).not.toContain('反对')
    expect(html).not.toContain('aria-')
  })

  test('renders compact empty state for owner and hides completely for third-party visitors when empty', () => {
    const ownerHtml = renderToStaticMarkup(createElement(ProfileCitationNetwork, {
      profile: owner,
      self: true,
      network: { totalPeers: 0, totalInteractions: 0, peers: [] },
    }))

    expect(ownerHtml).toContain('引用关系')
    expect(ownerHtml).toContain('暂无引用互动')

    const visitorHtml = renderToStaticMarkup(createElement(ProfileCitationNetwork, {
      profile: owner,
      self: false,
      network: { totalPeers: 0, totalInteractions: 0, peers: [] },
    }))

    expect(visitorHtml).toBe('')
  })
})
