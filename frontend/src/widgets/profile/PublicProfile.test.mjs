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

  test('uses two primary tabs (主页 and 内容), places profile header inside 主页 before highlights and boxed timeline', () => {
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
    expect(html).toContain('max-h-[420px] overflow-y-auto overscroll-contain rounded-lg border border-line')
    expect(html).toContain('完成 5 公里晨跑')
    expect(html).toContain('晨跑计划')
    expect(html).toContain('挑几条最能代表你想法的表达放在这里，最多 5 条')
    expect(html).toContain('挑选表达')

    const headerIndex = html.indexOf('<header')
    const homePanelIndex = html.indexOf('role="tabpanel"')
    const highlightsIndex = html.indexOf('精选表达')
    const timelineIndex = html.indexOf('时间线')
    expect(homePanelIndex).toBeGreaterThan(-1)
    expect(headerIndex).toBeGreaterThan(homePanelIndex)
    expect(highlightsIndex).toBeGreaterThan(headerIndex)
    expect(timelineIndex).toBeGreaterThan(highlightsIndex)
  })

  test('renders curated highlight cards from highlightItems without repeating author identity or being capped at 50 actions', () => {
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
          highlightGraphs: [
            {
              uuid: 'graph-old',
              title: '早期长期思考',
              description: '',
              ownerUuid: 'user-1',
              createdAt: '2026-01-01T08:00:00Z',
            },
          ],
          highlightItems: [
            {
              uuid: 'node-old',
              graphUuid: 'graph-old',
              parentUuid: null,
              authorUuid: 'user-1',
              markdown: '早期行动内容',
              expressionTitle: '为什么只记录真实推进',
              expressionMarkdown: '**先行动，再表达**：让观点长在具体实践之上。',
              images: [],
              citationCount: 7,
              createdAt: '2026-01-02T08:00:00Z',
              number: 3,
              code: '000003',
              branchOrder: 1,
            },
            {
              uuid: 'node-untitled',
              graphUuid: 'graph-old',
              parentUuid: 'node-old',
              authorUuid: 'user-1',
              markdown: '后续行动',
              expressionMarkdown: '无标题时直接展示正文摘录，不伪造节点编号。',
              images: [],
              citationCount: 0,
              createdAt: '2026-01-03T08:00:00Z',
              number: 4,
              code: '000004',
              branchOrder: 1,
            },
          ],
          highlightActions: [
            {
              uuid: 'node-old',
              graphUuid: 'graph-old',
              parentUuid: null,
              authorUuid: 'user-1',
              markdown: '早期行动内容',
              images: [],
              createdAt: '2026-01-02T08:00:00Z',
              number: 3,
              code: '000003',
              branchOrder: 1,
            },
            {
              uuid: 'node-untitled',
              graphUuid: 'graph-old',
              parentUuid: 'node-old',
              authorUuid: 'user-1',
              markdown: '后续行动',
              images: [],
              createdAt: '2026-01-03T08:00:00Z',
              number: 4,
              code: '000004',
              branchOrder: 1,
            },
          ],
          tab: 'home',
          active: true,
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
        }),
      ),
    )

    expect(html).toContain('精选表达')
    expect(html).toContain('data-highlight-node="node-old"')
    expect(html).toContain('为什么只记录真实推进')
    expect(html).toContain('先行动，再表达：让观点长在具体实践之上。')
    expect(html).toContain('无标题时直接展示正文摘录，不伪造节点编号。')
    expect(html).toContain('早期长期思考')
    expect(html).toContain('data-tooltip="7 次被引用"')
    expect(html).toContain('data-tooltip="1 次行动支撑"')
    expect(html).toContain('data-tooltip="2 次行动支撑"')
    const highlightSection = html.match(/<section class="border-b border-line py-5">[\s\S]*?<\/section>/)?.[0] ?? ''
    expect(highlightSection).not.toContain('bg-avatar-bg')
    expect(highlightSection).not.toContain('节点 000003')
    expect(highlightSection).not.toContain('000003')
    expect(highlightSection).not.toContain('表达 000004')
    expect(highlightSection).not.toContain('000004')
  })

  test('renders four detail subtab pills and inline search box for expressions/actions/graphs while hiding it on citations', () => {
    const actionsHtml = renderToStaticMarkup(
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

    expect(actionsHtml).toContain('data-profile-subtabs="content"')
    expect(actionsHtml).toContain('data-profile-subtab="expressions"')
    expect(actionsHtml).toContain('data-profile-subtab="citations"')
    expect(actionsHtml).toContain('data-profile-subtab="actions"')
    expect(actionsHtml).toMatch(/data-active="true"[^>]*data-profile-subtab="actions"|data-profile-subtab="actions"[^>]*data-active="true"/)
    expect(actionsHtml).toContain('data-profile-subtab="graphs"')
    expect(actionsHtml).not.toContain('data-profile-subtab="search"')
    expect(actionsHtml).toContain('placeholder="搜索行动正文或节点编号"')
    expect(actionsHtml).toMatch(/data-state="inactive"[^>]*><div class="pt-4"><header/)
    expect(actionsHtml).toMatch(/<span class="max-w-36 truncate font-medium text-ink">乔<\/span>/)

    const citationsHtml = renderToStaticMarkup(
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
          tab: 'citations',
          active: true,
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
        }),
      ),
    )
    expect(citationsHtml).not.toContain('type="search"')
    expect(citationsHtml).toContain('data-profile-citation-filters="true"')
    expect(citationsHtml).toContain('data-citation-direction="outgoing"')
    expect(citationsHtml).toContain('data-citation-direction="incoming"')
    expect(citationsHtml).toMatch(/data-active="true"[^>]*data-citation-direction="outgoing"|data-citation-direction="outgoing"[^>]*data-active="true"/)
    expect(citationsHtml).toContain('认可')
    expect(citationsHtml).toContain('质疑')
    expect(citationsHtml).toContain('反对')
  })

  test('filters profile citations by outgoing and incoming direction', () => {
    const otherUser = { ...baseProfile, uuid: 'user-2', name: '林' }
    const graph = {
      uuid: 'graph-1',
      title: '行动研究',
      description: '',
      ownerUuid: 'user-1',
      createdAt: '2026-12-01T08:00:00Z',
    }
    const actions = [
      {
        uuid: 'other-source',
        graphUuid: 'graph-1',
        parentUuid: null,
        authorUuid: 'user-2',
        markdown: '别人先做的事',
        expressionTitle: '他人的思路',
        expressionMarkdown: '他人的表达内容',
        images: [],
        createdAt: '2026-12-01T08:00:00Z',
        number: 1,
        code: '000001',
        branchOrder: 1,
      },
      {
        uuid: 'my-target',
        graphUuid: 'graph-1',
        parentUuid: null,
        mergedParentUuids: ['other-source'],
        authorUuid: 'user-1',
        markdown: '我引用了他人',
        citations: [{ sourceUuid: 'other-source', stance: 'adopt', opinion: '非常认同对方的思路', snapshot: '他人的表达内容' }],
        images: [],
        createdAt: '2026-12-02T08:00:00Z',
        number: 2,
        code: '000002',
        branchOrder: 1,
      },
      {
        uuid: 'my-source',
        graphUuid: 'graph-1',
        parentUuid: null,
        authorUuid: 'user-1',
        markdown: '我提出的方法',
        expressionTitle: '我的原创方法',
        expressionMarkdown: '我的表达内容',
        images: [],
        createdAt: '2026-12-03T08:00:00Z',
        number: 3,
        code: '000003',
        branchOrder: 1,
      },
      {
        uuid: 'other-target',
        graphUuid: 'graph-1',
        parentUuid: null,
        mergedParentUuids: ['my-source'],
        authorUuid: 'user-2',
        markdown: '别人引用了我',
        citations: [{ sourceUuid: 'my-source', stance: 'doubt', opinion: '这里还有待商榷', snapshot: '我的表达内容' }],
        images: [],
        createdAt: '2026-12-04T08:00:00Z',
        number: 4,
        code: '000004',
        branchOrder: 1,
      },
    ]

    const outgoingHtml = renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(PublicProfile, {
          profile: baseProfile,
          currentUserUuid: 'viewer-2',
          following: false,
          users: [baseProfile, otherUser],
          graphs: [graph],
          actions,
          tab: 'citations',
          citationDirection: 'outgoing',
          active: true,
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
        }),
      ),
    )
    expect(outgoingHtml).toContain('非常认同对方的思路')
    expect(outgoingHtml).not.toContain('这里还有待商榷')

    const incomingHtml = renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(PublicProfile, {
          profile: baseProfile,
          currentUserUuid: 'viewer-2',
          following: false,
          users: [baseProfile, otherUser],
          graphs: [graph],
          actions,
          tab: 'citations',
          citationDirection: 'incoming',
          active: true,
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
        }),
      ),
    )
    expect(incomingHtml).toContain('这里还有待商榷')
    expect(incomingHtml).not.toContain('非常认同对方的思路')
  })
})
