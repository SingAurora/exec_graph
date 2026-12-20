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
  location: {
    code: '350206',
    provinceCode: '350000',
    province: '福建省',
    cityCode: '350200',
    city: '厦门市',
    districtCode: '350206',
    district: '湖里区',
  },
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
        stats: { expressions: 12, actions: 34, citations: 8, adoptCitations: 5, doubtCitations: 2, rejectCitations: 1 },
        onSetUserFollow: () => false,
        onOpenGraph() {},
        onOpenNode() {},
      }),
    )

    expect(html).toContain('福建省')
    expect(html).toContain('data-tooltip="12 条观点"')
    expect(html).toContain('data-tooltip="34 条行动"')
    expect(html).toContain('data-tooltip="8 次被引用（认可 5 · 质疑 2 · 反对 1）"')
    expect(html).not.toContain('</strong> 表达')
    expect(html).not.toContain('</strong> 行动')
    expect(html).not.toContain('</strong> 图')

    const headerHtml = html.match(/<header[^>]*>[\s\S]*?<\/header>/)?.[0] ?? ''
    const locationIndex = headerHtml.indexOf('福建省')
    const exprIndex = headerHtml.indexOf('12 条观点')
    const actionIndex = headerHtml.indexOf('34 条行动')
    const citationIndex = headerHtml.indexOf('8 次被引用（认可 5 · 质疑 2 · 反对 1）')
    const bioIndex = headerHtml.indexOf('认真吃饭')

    expect(locationIndex).toBeGreaterThan(-1)
    expect(exprIndex).toBeGreaterThan(locationIndex)
    expect(actionIndex).toBeGreaterThan(exprIndex)
    expect(citationIndex).toBeGreaterThan(actionIndex)
    expect(bioIndex).toBeGreaterThan(citationIndex)

    const partialZeroHtml = renderToStaticMarkup(
      createElement(PublicProfile, {
        profile: baseProfile,
        currentUserUuid: 'user-1',
        following: false,
        users: [],
        graphs: [],
        actions: [],
        active: false,
        stats: { expressions: 2, actions: 3, citations: 5, adoptCitations: 5, doubtCitations: 0, rejectCitations: 0 },
        onSetUserFollow: () => false,
        onOpenGraph() {},
        onOpenNode() {},
      }),
    )
    expect(partialZeroHtml).toContain('data-tooltip="5 次被引用（认可 5 · 质疑 0 · 反对 0）"')

    const zeroCitationsHtml = renderToStaticMarkup(
      createElement(PublicProfile, {
        profile: baseProfile,
        currentUserUuid: 'user-1',
        following: false,
        users: [],
        graphs: [],
        actions: [],
        active: false,
        stats: { expressions: 1, actions: 1, citations: 0, adoptCitations: 0, doubtCitations: 0, rejectCitations: 0 },
        onSetUserFollow: () => false,
        onOpenGraph() {},
        onOpenNode() {},
      }),
    )
    expect(zeroCitationsHtml).toContain('data-tooltip="0 次被引用"')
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
            markdown: '完成 5 公里晨跑',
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
    expect(html).toContain('挑几条最能代表你想法的观点放在这里，最多 5 条')
    expect(html).toContain('挑选观点')

    const headerIndex = html.indexOf('<header')
    const homePanelIndex = html.indexOf('role="tabpanel"')
    const highlightsIndex = html.indexOf('精选观点')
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

    expect(html).toContain('精选观点')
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

  test('renders detail subtab pills and inline search boxes for expressions/problems/actions/graphs', () => {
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
    expect(actionsHtml).toContain('data-profile-subtab="problems"')
    expect(actionsHtml).not.toContain('data-profile-subtab="citations"')
    expect(actionsHtml).toContain('data-profile-subtab="actions"')
    expect(actionsHtml).toMatch(/data-active="true"[^>]*data-profile-subtab="actions"|data-profile-subtab="actions"[^>]*data-active="true"/)
    expect(actionsHtml).toContain('data-profile-subtab="graphs"')
    expect(actionsHtml).not.toContain('data-profile-subtab="search"')
    expect(actionsHtml).toContain('placeholder="搜索行动标题或正文"')
    expect(actionsHtml).toContain('title="行动排序"')
    expect(actionsHtml).toContain('最新记录')
    // 主 Tab、子 Tab 与搜索排序栏固定在列表滚动容器之外
    const actionSearchPos = actionsHtml.indexOf('placeholder="搜索行动标题或正文"')
    const actionScrollPos = actionsHtml.indexOf('overflow-y-auto overscroll-contain list-scroll')
    expect(actionSearchPos).toBeGreaterThan(-1)
    expect(actionScrollPos).toBeGreaterThan(actionSearchPos)
    expect(actionsHtml).toContain('h-10 w-full px-3')
    expect(actionsHtml.indexOf('mt-2.5 flex flex-wrap items-center gap-2.5')).toBeGreaterThan(actionsHtml.indexOf('data-profile-subtab="graphs"'))
    expect(actionsHtml).toMatch(/data-state="inactive"[^>]*><div class="pt-4"><header/)
    expect(actionsHtml).toMatch(/<span class="max-w-36 truncate font-medium text-ink">乔<\/span>/)

    const problemsHtml = renderToStaticMarkup(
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
          tab: 'problems',
          active: true,
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
        }),
      ),
    )
    expect(problemsHtml).toContain('placeholder="搜索问题标题或规则"')
    expect(problemsHtml).toContain('h-10 w-full px-3')
    expect(problemsHtml).toContain('最新演进')
    expect(problemsHtml).toContain('还没有发起过问题')
  })

  test('preserves server order and displays server totals in remote mode', () => {
    const html = renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(PublicProfile, {
          profile: baseProfile,
          currentUserUuid: 'user-1',
          following: false,
          users: [baseProfile],
          graphs: [],
          actions: [],
          remote: true,
          submittedQueries: { problems: '番茄' },
          problemSort: 'answers',
          totals: { problems: 28 },
          problems: [
            {
              uuid: 'prob-second',
              graphUuid: 'graph-1',
              graphTitle: '一锅番茄面的复盘与引用',
              authorUuid: 'user-1',
              title: '第二条（服务端排第一）',
              ruleText: '规则 A',
              bestGeneration: 1,
              answerCount: 1,
              version: 1,
              lastActivityAt: '2026-12-08T10:00:00+08:00',
              createdAt: '2026-12-08T10:00:00+08:00',
              updatedAt: '2026-12-08T10:00:00+08:00',
            },
            {
              uuid: 'prob-first',
              graphUuid: 'graph-1',
              graphTitle: '一锅番茄面的复盘与引用',
              authorUuid: 'user-1',
              title: '第一条（服务端排第二）',
              ruleText: '规则 B',
              bestGeneration: 2,
              answerCount: 5,
              version: 1,
              lastActivityAt: '2026-12-08T12:45:00+08:00',
              createdAt: '2026-12-08T12:00:00+08:00',
              updatedAt: '2026-12-08T12:45:00+08:00',
            },
          ],
          tab: 'problems',
          active: true,
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
          onOpenProblem() {},
        }),
      ),
    )
    expect(html).toContain('找到 28 个问题')
    expect(html).toContain('最多回答')
    expect(html.indexOf('第二条（服务端排第一）')).toBeLessThan(html.indexOf('第一条（服务端排第二）'))
  })

  test('renders authored problems list in the problems subtab', () => {
    const html = renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(PublicProfile, {
          profile: baseProfile,
          currentUserUuid: 'user-1',
          following: false,
          users: [baseProfile],
          graphs: [],
          actions: [],
          problems: [
            {
              uuid: 'prob-1',
              graphUuid: 'graph-1',
              graphTitle: '一锅番茄面的复盘与引用',
              authorUuid: 'user-1',
              title: '如何把番茄面的汤底熬浓又不糊锅',
              ruleText: '结合真实下锅复盘，说明火候控制变量。',
              bestGeneration: 2,
              answerCount: 3,
              version: 1,
              lastActivityAt: '2026-12-08T12:45:00+08:00',
              createdAt: '2026-12-08T12:00:00+08:00',
              updatedAt: '2026-12-08T12:45:00+08:00',
            },
          ],
          tab: 'problems',
          active: true,
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
          onOpenProblem() {},
        }),
      ),
    )
    expect(html).toContain('如何把番茄面的汤底熬浓又不糊锅')
    expect(html).toContain('一锅番茄面的复盘与引用')
    expect(html).toContain('3 条有效回答')
  })

  test('shows New Graph tool and empty state for owner, hides it for visitors, and shows skeleton while loading', () => {
    const ownerEmptyHtml = renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(PublicProfile, {
          profile: baseProfile,
          currentUserUuid: 'user-1',
          following: false,
          users: [baseProfile],
          graphs: [],
          actions: [],
          tab: 'graphs',
          graphsLoaded: true,
          graphsLoading: false,
          active: true,
          onCreateGraph() {},
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
        }),
      ),
    )
    expect(ownerEmptyHtml).toContain('新建引文图')
    expect(ownerEmptyHtml).toContain('pill-action-button')
    expect(ownerEmptyHtml).toContain('title="引文图排序"')
    expect(ownerEmptyHtml).toContain('最近活跃')
    expect(ownerEmptyHtml).toContain('你还没有创建过引文图')
    expect(ownerEmptyHtml).not.toContain('管理行动图')
    const graphsTabPos = ownerEmptyHtml.indexOf('data-profile-subtab="graphs"')
    const createGraphPos = ownerEmptyHtml.indexOf('新建引文图')
    const graphSearchPos = ownerEmptyHtml.indexOf('placeholder="搜索引文图名称或简介"')
    expect(createGraphPos).toBeGreaterThan(graphsTabPos)
    expect(graphSearchPos).toBeGreaterThan(createGraphPos)
    expect(ownerEmptyHtml).toContain('h-10 w-full px-3')

    const ownerLoadingHtml = renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(PublicProfile, {
          profile: baseProfile,
          currentUserUuid: 'user-1',
          following: false,
          users: [baseProfile],
          graphs: [],
          actions: [],
          tab: 'graphs',
          graphsLoaded: false,
          graphsLoading: true,
          active: true,
          onCreateGraph() {},
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
        }),
      ),
    )
    expect(ownerLoadingHtml).toContain('animate-pulse')
    expect(ownerLoadingHtml).not.toContain('暂无内容')
    expect(ownerLoadingHtml).not.toContain('你还没有创建过引文图')

    const visitorHtml = renderToStaticMarkup(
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
          tab: 'graphs',
          graphsLoaded: true,
          graphsLoading: false,
          active: true,
          onCreateGraph() {},
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
        }),
      ),
    )
    expect(visitorHtml).not.toContain('新建引文图')
    expect(visitorHtml).not.toContain('你还没有创建过引文图')
  })

  test('renders ProfileHome timeline with separated title, body excerpt, support count, progress spine and latest pulse', () => {
    const html = renderToStaticMarkup(
      createElement(PublicProfile, {
        profile: baseProfile,
        currentUserUuid: 'user-1',
        following: false,
        users: [baseProfile],
        graphs: [],
        actions: [
          {
            uuid: 'act-1',
            graphUuid: '',
            number: 1,
            authorUuid: 'user-1',
            title: '熟铁锅与不粘锅起沙效率实测',
            markdown: '同一灶眼中小火档位对比，厚底不粘锅 6 分钟稳定出沙。',
            objectiveMarkdown: '同一灶眼中小火档位对比，厚底不粘锅 6 分钟稳定出沙。',
            expressionCount: 3,
            images: [],
            conversation: [],
            createdAt: '2026-10-02T09:00:00+08:00',
          },
          {
            uuid: 'act-2',
            graphUuid: '',
            number: 2,
            authorUuid: 'user-1',
            title: '更换大番茄品种对照',
            markdown: '沙瓤番茄去皮切丁后出汁速度提升近一倍。',
            objectiveMarkdown: '沙瓤番茄去皮切丁后出汁速度提升近一倍。',
            expressionCount: 1,
            images: [],
            conversation: [],
            createdAt: '2026-10-01T09:00:00+08:00',
          },
        ],
        tab: 'home',
        active: true,
        onSetUserFollow: () => false,
        onOpenGraph() {},
        onOpenNode() {},
      }),
    )

    expect(html).toContain('profile-timeline-spine')
    expect(html).toContain('profile-timeline-pulse')
    expect(html).toContain('profile-timeline-date')
    expect(html).toContain('2 条记录')
    expect(html).toContain('熟铁锅与不粘锅起沙效率实测')
    expect(html).toContain('厚底不粘锅 6 分钟稳定出沙')
    expect(html).toContain('data-tooltip="支撑 3 条观点"')
    // 左侧时间标尺位于标题之前，卡片内依次为标题 → 正文摘要 → 支撑数
    const datePos = html.indexOf('profile-timeline-date')
    const titlePos = html.indexOf('熟铁锅与不粘锅起沙效率实测')
    const bodyPos = html.indexOf('厚底不粘锅 6 分钟稳定出沙')
    const supportPos = html.indexOf('data-tooltip="支撑 3 条观点"')
    expect(datePos).toBeGreaterThan(-1)
    expect(datePos).toBeLessThan(titlePos)
    expect(titlePos).toBeLessThan(bodyPos)
    expect(bodyPos).toBeLessThan(supportPos)
  })

  test('merges empty home sections into one third-party empty state and hides only empty sections when partially populated', () => {
    const emptyVisitorHtml = renderToStaticMarkup(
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
          highlightItems: [],
          citationNetwork: { totalPeers: 0, totalInteractions: 0, peers: [] },
          tab: 'home',
          active: true,
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
        }),
      ),
    )

    expect(emptyVisitorHtml).toContain('data-profile-empty="visitor"')
    expect(emptyVisitorHtml).toContain('TA 还没有公开动态')
    expect(emptyVisitorHtml).not.toContain('精选观点')
    expect(emptyVisitorHtml).not.toContain('引用关系')
    expect(emptyVisitorHtml).not.toContain('时间线')
    expect(emptyVisitorHtml).not.toContain('发表观点并引用他人观点')

    const partialVisitorHtml = renderToStaticMarkup(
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
          homeActions: [
            {
              uuid: 'act-only',
              graphUuid: '',
              number: 1,
              authorUuid: 'user-1',
              title: '首次公开实验记录',
              markdown: '记录第一步实测结果。',
              objectiveMarkdown: '记录第一步实测结果。',
              images: [],
              conversation: [],
              createdAt: '2026-10-02T09:00:00+08:00',
            },
          ],
          highlightItems: [],
          citationNetwork: { totalPeers: 0, totalInteractions: 0, peers: [] },
          tab: 'home',
          active: true,
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
        }),
      ),
    )

    expect(partialVisitorHtml).toContain('时间线')
    expect(partialVisitorHtml).toContain('首次公开实验记录')
    expect(partialVisitorHtml).not.toContain('精选观点')
    expect(partialVisitorHtml).not.toContain('引用关系')
    expect(partialVisitorHtml).not.toContain('TA 还没有公开动态')

    const emptyOwnerHtml = renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(PublicProfile, {
          profile: baseProfile,
          currentUserUuid: 'user-1',
          following: false,
          users: [baseProfile],
          graphs: [],
          actions: [],
          highlightItems: [],
          citationNetwork: { totalPeers: 0, totalInteractions: 0, peers: [] },
          tab: 'home',
          active: true,
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
        }),
      ),
    )

    expect(emptyOwnerHtml).toContain('精选观点')
    expect(emptyOwnerHtml).toContain('引用关系')
    expect(emptyOwnerHtml).toContain('时间线')
    expect(emptyOwnerHtml).toContain('还没有行动记录')
    expect(emptyOwnerHtml).not.toContain('TA 还没有公开动态')
  })

  test('renders error state with retry action instead of false empty copy when a content subtab fails to load', () => {
    const html = renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(PublicProfile, {
          profile: baseProfile,
          currentUserUuid: 'user-1',
          following: false,
          users: [baseProfile],
          graphs: [],
          actions: [],
          paperExpressions: [],
          tab: 'expressions',
          active: true,
          tabErrors: { expressions: '服务暂时不可用' },
          onRetryTab: { expressions() {} },
          onSetUserFollow: () => false,
          onOpenGraph() {},
          onOpenNode() {},
        }),
      ),
    )

    expect(html).toContain('加载失败')
    expect(html).toContain('服务暂时不可用')
    expect(html).toContain('重新加载')
    expect(html).not.toContain('还没有发布过观点')
  })
})
