import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToastProvider } from '../../shared/ui/toast/Toast.tsx'
import { PublicProfile } from './PublicProfile.tsx'

const baseProfile = {
  uuid: 'user-1',
  name: '乔',
  email: 'qiao@example.com',
  gender: 'unknown',
  bio: '**认真吃饭**，认真生活。',
  bioMarkdown: true,
  location: { code: '350206' },
  avatar: '',
  activeDays: 0,
}

describe('PublicProfile', () => {
  test('renders icon stats row below location and before biography, matching profile cards', () => {
    const html = renderToStaticMarkup(
      createElement(PublicProfile, {
        profile: baseProfile,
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

    const headerHtml = html.match(/<header[^>]*>[\s\S]*?<\/header>/)?.[0] ?? ''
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

  test('uses two primary tabs (主页 and 内容), places profile header inside 主页 before highlights and timeline without nested scroll', () => {
    const html = renderToStaticMarkup(
      createElement(PublicProfile, {
        profile: baseProfile,
        currentUserUuid: 'user-1',
        following: false,
        users: [baseProfile],
        graphs: [
          {
            uuid: 'graph-1',
            title: '晨跑计划',
            description: '',
            ownerUuid: 'user-1',
            createdAt: '2026-12-01T08:00:00Z',
          },
        ],
        actions: [
          {
            uuid: 'node-1',
            graphUuid: 'graph-1',
            parentUuid: null,
            authorUuid: 'user-1',
            markdown: '坚持晨跑第五天',
            objectiveMarkdown: '完成 5 公里晨跑',
            images: [],
            createdAt: '2026-12-05T08:00:00Z',
            branchOrder: 1,
          },
        ],
        tab: 'home',
        active: true,
        onSetUserFollow: () => false,
        onOpenGraph() {},
        onOpenNode() {},
      }),
    )

    expect(html).toContain('主页')
    expect(html).toContain('内容')
    expect(html).not.toContain('data-profile-subtabs="content"')
    expect(html).not.toContain('h-[420px]')
    expect(html).toContain('完成 5 公里晨跑')
    expect(html).toContain('晨跑计划')

    const headerIndex = html.indexOf('<header')
    const homePanelIndex = html.indexOf('role="tabpanel"')
    const highlightsIndex = html.indexOf('主页精选')
    const timelineIndex = html.indexOf('时间线')
    expect(homePanelIndex).toBeGreaterThan(-1)
    expect(headerIndex).toBeGreaterThan(homePanelIndex)
    expect(highlightsIndex).toBeGreaterThan(headerIndex)
    expect(timelineIndex).toBeGreaterThan(highlightsIndex)
  })

  test('renders detail subtab pills under 内容 when viewing detail tabs and shows compact author chip for visitors', () => {
    const html = renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(PublicProfile, {
          profile: baseProfile,
          currentUserUuid: 'viewer-2',
          following: false,
          users: [baseProfile],
          graphs: [],
          actions: [],
          tab: 'actions',
          active: true,
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
        }),
      ),
    )

    expect(html).toContain('data-profile-subtabs="content"')
    expect(html).toContain('data-profile-subtab="expressions"')
    expect(html).toContain('data-profile-subtab="citations"')
    expect(html).toContain('data-profile-subtab="actions"')
    expect(html).toMatch(/data-active="true"[^>]*data-profile-subtab="actions"|data-profile-subtab="actions"[^>]*data-active="true"/)
    expect(html).toContain('data-profile-subtab="graphs"')
    expect(html).toContain('data-profile-subtab="search"')
    expect(html).toMatch(/data-state="inactive"[^>]*><div class="pt-4"><header/)
    expect(html).toMatch(/<span class="max-w-36 truncate font-medium text-ink">乔<\/span>/)
  })
})
