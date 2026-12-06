import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { PublicProfile } from './PublicProfile.tsx'

describe('PublicProfile', () => {
  test('renders icon stats row below location and before biography, matching profile cards', () => {
    const html = renderToStaticMarkup(
      createElement(PublicProfile, {
        profile: {
          uuid: 'user-1',
          name: '乔',
          email: 'qiao@example.com',
          gender: 'unknown',
          bio: '**认真吃饭**，认真生活。',
          bioMarkdown: true,
          location: { code: '350206' },
          avatar: '',
          activeDays: 0,
        },
        currentUserUuid: 'user-1',
        following: false,
        users: [],
        graphs: [],
        actions: [],
        active: false,
        stats: { expressions: 12, actions: 34, citations: 8 },
        onSetUserFollow: () => false,
        onOpenGraph() {},
        onOpenNode() {},
      }),
    )

    expect(html).toContain('福建省')
    expect(html).toContain('data-tooltip="12 条表达"')
    expect(html).toContain('data-tooltip="34 条行动"')
    expect(html).toContain('data-tooltip="8 次被引用"')
    expect(html).not.toContain('</strong> 表达')
    expect(html).not.toContain('</strong> 行动')
    expect(html).not.toContain('</strong> 图')

    const headerHtml = html.match(/<header>[\s\S]*?<\/header>/)?.[0] ?? ''
    const locationIndex = headerHtml.indexOf('福建省')
    const exprIndex = headerHtml.indexOf('12 条表达')
    const actionIndex = headerHtml.indexOf('34 条行动')
    const citationIndex = headerHtml.indexOf('8 次被引用')
    const bioIndex = headerHtml.indexOf('认真吃饭')

    expect(locationIndex).toBeGreaterThan(-1)
    expect(exprIndex).toBeGreaterThan(locationIndex)
    expect(actionIndex).toBeGreaterThan(exprIndex)
    expect(citationIndex).toBeGreaterThan(actionIndex)
    expect(bioIndex).toBeGreaterThan(citationIndex)
  })
})
