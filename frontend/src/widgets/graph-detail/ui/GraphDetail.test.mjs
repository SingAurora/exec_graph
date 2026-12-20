import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToastProvider } from '../../../shared/ui/toast/Toast.tsx'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import { GraphHeader } from '../../../entities/graph/ui/GraphHeader.tsx'
import { expressionKeys } from '../../../entities/expression/api/expressions.ts'
import { problemKeys } from '../../../entities/problem/api/problems.ts'
import { ActionGraphLegend, ActionGraphLegendHover } from '../../../entities/graph/ui/ActionGraphLegend.tsx'
import { GraphDetail } from './GraphDetail.tsx'

const graph = {
  uuid: 'graph-1',
  title: '一锅番茄面的复盘与引用',
  description: '记录不同煮面做法的效果差异。',
  descriptionMarkdown: false,
  avatar: '',
  backgroundImage: '',
  ownerUuid: 'user-1',
  participantUuids: ['user-1'],
  createdAt: '2026-12-01T08:00:00+08:00',
  version: 1,
}

const users = [{
  uuid: 'user-1',
  name: '乔',
  avatar: '',
  backgroundImage: '',
  bio: '',
  gender: 'unknown',
}]

const actions = [{
  uuid: 'node-1',
  graphUuid: 'graph-1',
  number: 1,
  authorUuid: 'user-1',
  title: '先炒蛋再下番茄',
  expressionTitle: '先炒蛋再下番茄的顺序更稳',
  expressionMarkdown: '蛋先盛出再炒番茄出汁，成品不容易散。',
  markdown: '先炒蛋再下番茄出汁。',
  images: [],
  conversation: [],
  createdAt: '2026-12-01T08:30:00+08:00',
}]

describe('GraphDetail split layout (fixed left graph + scrollable right tabs)', () => {
  test('renders fixed left graph pane and right 3 journal tabs (观点/问题/设置) with 写观点/发起问题 buttons and scrollable content pane', () => {
    const client = new QueryClient()
    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        ToastProvider,
        null,
        createElement(
          TooltipProvider,
          null,
          createElement(GraphDetail, {
            graph,
            active: true,
            currentUserUuid: 'user-1',
            users,
            actions,
            following: false,
            onCreateAction() {},
            onContinueAction() {},
            onOpenActionArchive() {},
            onUpdateGraph() {},
            onEditExpression() {},
            onDeleteNode: async () => {},
            onDeleteGraph: async () => true,
            onSetGraphFollow: () => true,
          }),
        ),
      ),
    ))

    const exprTabPos = html.indexOf('role="tab"')
    const settingsPos = html.indexOf('设置')
    const searchPos = html.indexOf('data-citation-search-box')
    const sortSelectPos = html.indexOf('title="观点排序"')

    expect(exprTabPos).toBeGreaterThan(-1)
    expect(settingsPos).toBeGreaterThan(exprTabPos)
    expect(searchPos).toBeGreaterThan(settingsPos)
    expect(sortSelectPos).toBeGreaterThan(searchPos)
    expect(html).toContain('data-tag-dropdown-toggle')
    // 网页端「写观点」与「发起问题」按钮已暂行隐藏，改由 MCP 接入操作
    expect(html).not.toContain('写观点')
    expect(html).not.toContain('title="在这张引文图下发起新问题"')
    expect(html).toContain('最多引用')
    expect(html).toContain('!h-10 !min-w-[104px]')
    expect(html).toContain('grid-cols-[minmax(320px,42%)_minmax(0,1fr)]')
    expect(html).toContain('overflow-y-auto overscroll-contain')
    expect(html).not.toContain('打开悬浮引文画布探索表达引用关系')

    const tablistHtml = html.match(/<div role="tablist"[\s\S]*?<\/div>/)?.[0] ?? ''
    expect(tablistHtml).toContain('观点')
    expect(tablistHtml).toContain('问题')
    expect(tablistHtml).not.toContain('行动')
    expect(tablistHtml).not.toContain('探索')
    expect(html).not.toContain('创建行动')
  })

  test('renders embedded ProblemDetail inside right scrollable pane and highlights problem answers on left graph when externalFocus specifies problemUuid', () => {
    const client = new QueryClient()
    client.setQueryData(expressionKeys.graphNetwork(graph.uuid), {
      expressions: [
        {
          uuid: 'node-1',
          graphUuid: 'graph-1',
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          title: '先炒蛋再下番茄',
          markdown: '先炒蛋再下番茄出汁。',
          citationCount: 1,
          createdAt: '2026-12-01T08:30:00+08:00',
          version: 1,
        },
        {
          uuid: 'node-2',
          graphUuid: 'graph-1',
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          title: '盐激出汁更稳定',
          markdown: '在第一版基础上撒一点盐加速出汁。',
          citationCount: 0,
          createdAt: '2026-12-01T09:10:00+08:00',
          version: 1,
        },
        {
          uuid: 'node-unrelated-root',
          graphUuid: 'graph-1',
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          title: '无关配菜的初始记录',
          markdown: '尝试煎配菜。',
          citationCount: 1,
          createdAt: '2026-12-01T09:15:00+08:00',
          version: 1,
        },
        {
          uuid: 'node-unrelated',
          graphUuid: 'graph-1',
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          title: '完全无关的配菜记录',
          markdown: '煎了根火腿肠。',
          citationCount: 0,
          createdAt: '2026-12-01T09:20:00+08:00',
          version: 1,
        },
        {
          uuid: 'node-isolated',
          graphUuid: 'graph-1',
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          title: '没有本图引用的孤立观点',
          markdown: '仅在右侧列表展示。',
          citationCount: 0,
          createdAt: '2026-12-01T09:25:00+08:00',
          version: 1,
        },
      ],
      citations: [
        {
          uuid: 'cite-1',
          sourceExpressionUuid: 'node-1',
          targetExpressionUuid: 'node-2',
          stance: 'adopt',
          opinion: '延续基础顺序并补充控火细节',
          sourceTitle: '先炒蛋再下番茄',
          sourceMarkdownExcerpt: '先炒蛋再下番茄出汁。',
          createdAt: '2026-12-01T09:10:00+08:00',
        },
        {
          uuid: 'cite-unrelated',
          sourceExpressionUuid: 'node-unrelated-root',
          targetExpressionUuid: 'node-unrelated',
          stance: 'adopt',
          opinion: '配菜分支补充',
          sourceTitle: '无关配菜的初始记录',
          sourceMarkdownExcerpt: '尝试煎配菜。',
          createdAt: '2026-12-01T09:20:00+08:00',
        },
      ],
    })
    client.setQueryData(problemKeys.detail('prob-1'), {
      uuid: 'prob-1',
      graphUuid: 'graph-1',
      graphTitle: graph.title,
      authorUuid: 'user-1',
      author: { uuid: 'user-1', name: '乔', avatar: '' },
      title: '如何稳定炒出浓郁番茄底',
      ruleText: '请结合真实下锅记录说明关键变量。',
      answerCount: 2,
      version: 1,
      createdAt: '2026-12-01T09:00:00+08:00',
      updatedAt: '2026-12-01T09:15:00+08:00',
      lastActivityAt: '2026-12-01T09:15:00+08:00',
    })
    client.setQueryData(problemKeys.answers('prob-1', 1), {
      items: [
        {
          uuid: 'ans-2',
          problemUuid: 'prob-1',
          graphUuid: 'graph-1',
          nodeUuid: 'node-2',
          nodeCode: '2',
          nodeNumber: 2,
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          expressionTitle: '盐激出汁更稳定',
          expressionSnapshot: '在第一版基础上撒一点盐加速出汁。',
          citations: [],
          reviewStatus: 'accepted',
          reviewSummary: '实操细节更完整',
          reviewReasoningMarkdown: '通过实操对比给出控火节点。',
          reviewModel: 'deepseek-chat',
          createdAt: '2026-12-01T09:10:00+08:00',
        },
        {
          uuid: 'ans-1',
          problemUuid: 'prob-1',
          graphUuid: 'graph-1',
          nodeUuid: 'node-1',
          nodeCode: '1',
          nodeNumber: 1,
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          expressionTitle: '先炒蛋再下番茄',
          expressionSnapshot: '先炒蛋再下番茄出汁。',
          citations: [],
          reviewStatus: 'accepted',
          reviewSummary: '步骤清晰',
          reviewReasoningMarkdown: '提供了基础出汁步骤。',
          reviewModel: 'deepseek-chat',
          createdAt: '2026-12-01T08:30:00+08:00',
        },
      ],
      total: 2,
      page: 1,
      pageSize: 30,
      hasMore: false,
    })

    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        ToastProvider,
        null,
        createElement(
          TooltipProvider,
          null,
          createElement(GraphDetail, {
            graph,
            externalFocus: { requestId: 'req-prob-1', problemUuid: 'prob-1' },
            currentUserUuid: 'user-1',
            users,
            actions,
            following: false,
            onCreateAction() {},
            onContinueAction() {},
            onOpenActionArchive() {},
            onUpdateGraph() {},
            onEditExpression() {},
            onDeleteNode: async () => {},
            onDeleteGraph: () => false,
            onSetGraphFollow: () => false,
          }),
        ),
      ),
    ))

    expect(html).toContain('grid-cols-[minmax(320px,42%)_minmax(0,1fr)]')
    expect(html).toContain('data-graph-detail-bar')
    expect(html).toContain('title="返回问题列表"')
    expect(html).toContain('问题详情')
    expect(html).not.toContain('定位节点')
    expect(html).toContain('如何稳定炒出浓郁番茄底')
    expect(html).toContain('title="编辑问题"')
    expect(html).not.toContain('回应此问题')
    expect(html).not.toContain('role="tablist"')
    // 左侧节点图应自动进入问题高亮态：展示高亮条、定位最新回答为焦点，并将无关节点降噪
    expect(html).toContain('data-problem-graph-highlight="prob-1"')
    expect(html).toContain('· 2 条回答')
    expect(html).toContain('title="定位最新回答"')
    expect(html).toMatch(/data-action-id="node-2"[^>]*data-highlight-tip="true"[^>]*data-selected="true"/)
    expect(html).toMatch(/data-action-id="node-unrelated"[^>]*data-outside="true"/)
    // 暂未在本图连线的孤立观点也会显示在关系图画布中，并在问题聚焦时作为无关节点柔和降噪
    expect(html).toMatch(/data-action-id="node-isolated"[^>]*data-outside="true"/)
  })

  test('renders graph canvas even when expressions have no in-graph citation links, and shows empty state only with zero expressions', () => {
    const client = new QueryClient()
    client.setQueryData(expressionKeys.graphNetwork(graph.uuid), {
      graphUuid: graph.uuid,
      expressions: [
        {
          uuid: 'node-only',
          graphUuid: graph.uuid,
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          title: '首条观点',
          markdown: '尚未与他人互相引用。',
          citationCount: 0,
          createdAt: '2026-12-01T08:30:00+08:00',
          version: 1,
        },
      ],
      citations: [],
    })
    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        ToastProvider,
        null,
        createElement(
          TooltipProvider,
          null,
          createElement(GraphDetail, {
            graph,
            active: true,
            currentUserUuid: 'user-1',
            users,
            actions: [],
            following: false,
            onCreateAction() {},
            onContinueAction() {},
            onOpenActionArchive() {},
            onUpdateGraph() {},
            onEditExpression() {},
            onDeleteNode: async () => {},
            onDeleteGraph: async () => true,
            onSetGraphFollow: () => true,
          }),
        ),
      ),
    ))

    expect(html).toContain('data-action-id="node-only"')
    expect(html).not.toContain('data-graph-network-empty')

    const emptyClient = new QueryClient()
    emptyClient.setQueryData(expressionKeys.graphNetwork(graph.uuid), {
      graphUuid: graph.uuid,
      expressions: [],
      citations: [],
    })
    const emptyHtml = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client: emptyClient },
      createElement(
        ToastProvider,
        null,
        createElement(
          TooltipProvider,
          null,
          createElement(GraphDetail, {
            graph,
            active: true,
            currentUserUuid: 'user-1',
            users,
            actions: [],
            following: false,
            onCreateAction() {},
            onContinueAction() {},
            onOpenActionArchive() {},
            onUpdateGraph() {},
            onEditExpression() {},
            onDeleteNode: async () => {},
            onDeleteGraph: async () => true,
            onSetGraphFollow: () => true,
          }),
        ),
      ),
    ))

    expect(emptyHtml).toContain('data-graph-network-empty')
    expect(emptyHtml).toContain('引文网络尚未生长')
  })

  test('expression detail highlights current node plus 1-hop directly cited and citing nodes, dimming 2-hop ancestors and downstream', () => {
    const client = new QueryClient()
    client.setQueryData(expressionKeys.graphNetwork(graph.uuid), {
      expressions: [
        {
          uuid: 'node-0',
          graphUuid: 'graph-1',
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          title: '更早的间接祖先观点',
          markdown: '最初尝试。',
          citationCount: 1,
          createdAt: '2026-12-01T08:00:00+08:00',
          version: 1,
        },
        {
          uuid: 'node-1',
          graphUuid: 'graph-1',
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          title: '本节点直接引用的观点',
          markdown: '直接被引用的前置经验。',
          citationCount: 1,
          createdAt: '2026-12-01T08:30:00+08:00',
          version: 1,
        },
        {
          uuid: 'node-2',
          graphUuid: 'graph-1',
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          title: '当前查看的观点',
          markdown: '基于 node-1 提出的观点。',
          citationCount: 1,
          createdAt: '2026-12-01T09:00:00+08:00',
          version: 1,
        },
        {
          uuid: 'node-3',
          graphUuid: 'graph-1',
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          title: '直接引用本节点的观点',
          markdown: '直接引用了 node-2。',
          citationCount: 1,
          createdAt: '2026-12-01T09:30:00+08:00',
          version: 1,
        },
        {
          uuid: 'node-4',
          graphUuid: 'graph-1',
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          title: '更远下游观点',
          markdown: '间接延伸自 node-3。',
          citationCount: 0,
          createdAt: '2026-12-01T10:00:00+08:00',
          version: 1,
        },
      ],
      citations: [
        {
          uuid: 'cite-01',
          sourceExpressionUuid: 'node-0',
          targetExpressionUuid: 'node-1',
          stance: 'adopt',
          opinion: '延续祖先做法',
          sourceTitle: '更早的间接祖先观点',
          sourceMarkdownExcerpt: '最初尝试。',
          createdAt: '2026-12-01T08:30:00+08:00',
        },
        {
          uuid: 'cite-12',
          sourceExpressionUuid: 'node-1',
          targetExpressionUuid: 'node-2',
          stance: 'adopt',
          opinion: '参考了前置经验',
          sourceTitle: '本节点直接引用的观点',
          sourceMarkdownExcerpt: '直接被引用的前置经验。',
          createdAt: '2026-12-01T09:00:00+08:00',
        },
        {
          uuid: 'cite-23',
          sourceExpressionUuid: 'node-2',
          targetExpressionUuid: 'node-3',
          stance: 'adopt',
          opinion: '下游参考了当前观点',
          sourceTitle: '当前查看的观点',
          sourceMarkdownExcerpt: '基于 node-1 提出的观点。',
          createdAt: '2026-12-01T09:30:00+08:00',
        },
        {
          uuid: 'cite-34',
          sourceExpressionUuid: 'node-3',
          targetExpressionUuid: 'node-4',
          stance: 'adopt',
          opinion: '继续延伸',
          sourceTitle: '直接引用本节点的观点',
          sourceMarkdownExcerpt: '直接引用了 node-2。',
          createdAt: '2026-12-01T10:00:00+08:00',
        },
      ],
    })

    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        ToastProvider,
        null,
        createElement(
          TooltipProvider,
          null,
          createElement(GraphDetail, {
            graph,
            externalFocus: { requestId: 'req-expr-2', nodeUuid: 'node-2', mode: 'expression' },
            currentUserUuid: 'user-1',
            users,
            actions,
            following: false,
            onCreateAction() {},
            onContinueAction() {},
            onOpenActionArchive() {},
            onUpdateGraph() {},
            onEditExpression() {},
            onDeleteNode: async () => {},
            onDeleteGraph: () => false,
            onSetGraphFollow: () => false,
          }),
        ),
      ),
    ))

    const buttonFor = (id) => html.match(new RegExp(`<button[^>]*data-action-id="${id}"[^>]*>`))?.[0] ?? ''
    // 本节点、直接引用的节点（1 跳上游）与直接引用本节点的节点（1 跳下游）高亮且不淡化
    expect(buttonFor('node-2')).toContain('data-highlight-tip="true"')
    expect(buttonFor('node-2')).toContain('data-selected="true"')
    expect(buttonFor('node-2')).not.toContain('data-outside="true"')
    expect(buttonFor('node-1')).not.toContain('data-outside="true"')
    expect(buttonFor('node-3')).not.toContain('data-outside="true"')
    // 2 跳及以上间接祖先与间接下游一律淡化
    expect(buttonFor('node-0')).toContain('data-outside="true"')
    expect(buttonFor('node-4')).toContain('data-outside="true"')
  })

  test('GraphHeader renders separated 5:1 banner and paper footer with rounded-square graph avatar', () => {
    const fullHtml = renderToStaticMarkup(createElement(GraphHeader, {
      graph,
      participantCount: 3,
      expressionCount: 5,
      citationCount: 2,
      problemCount: 4,
      lastActionAt: '2026-12-01T08:30:00+08:00',
      actions: createElement('button', { type: 'button' }, '创建行动'),
    }))
    expect(fullHtml).toContain('aspect-[5/1]')
    expect(fullHtml).toContain('<img ')
    expect(fullHtml).toContain('size-[72px] rounded-[16px]')
    expect(fullHtml).toContain('一锅番茄面的复盘与引用')
    expect(fullHtml).toContain('data-tooltip="3 人参与"')
    expect(fullHtml).toContain('data-tooltip="5 条观点"')
    expect(fullHtml).toContain('data-tooltip="2 条引用"')
    expect(fullHtml).toContain('data-tooltip="4 个问题"')
    expect(fullHtml).not.toContain('图主')
    expect(fullHtml).not.toContain('border-b border-line')
    expect(fullHtml).toContain('data-tooltip="最近活跃：')
    expect(fullHtml).not.toContain('>最近活跃 ')
    expect(fullHtml).toContain('<time')
    expect(fullHtml).not.toContain('<dl')
    expect(fullHtml).toContain('创建行动')
    expect(fullHtml).not.toContain('min-h-[240px]')
    expect(fullHtml).not.toContain('bg-white/30')
  })

  test('ActionGraphLegend and hover trigger render citation semantics without legacy action tree labels', () => {
    const legendHtml = renderToStaticMarkup(createElement(ActionGraphLegend))
    expect(legendHtml).toContain('引用观点')
    expect(legendHtml).toContain('认可')
    expect(legendHtml).toContain('质疑')
    expect(legendHtml).toContain('反对')
    expect(legendHtml).toContain('已钉住链路')
    expect(legendHtml).toContain('节点越大被引用越多')
    expect(legendHtml).toContain('拖拽空白处平移')
    expect(legendHtml).not.toContain('含观点')
    expect(legendHtml).not.toContain('行动接续')
    expect(legendHtml).not.toContain('节点层级')

    const legendTriggerHtml = renderToStaticMarkup(createElement(ActionGraphLegendHover))
    expect(legendTriggerHtml).toContain('data-graph-legend-trigger="true"')
    expect(legendTriggerHtml).toContain('图例')
  })

  test('hides write, create problem, settings, and follow buttons in guest read-only mode', () => {
    const client = new QueryClient()
    const guestHtml = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        ToastProvider,
        null,
        createElement(
          TooltipProvider,
          null,
          createElement(GraphDetail, {
            graph,
            actions,
            users,
            currentUserUuid: '',
            following: false,
            onCreateAction() {},
            onContinueAction() {},
            onOpenActionArchive() {},
            onUpdateGraph() {},
            onEditAction() {},
            onEditExpression() {},
            onClearExpression() {},
            onDeleteNode() {},
            onDeleteGraph: async () => true,
            onSetGraphFollow: () => true,
          }),
        ),
      ),
    ))
    expect(guestHtml).toContain('一锅番茄面的复盘与引用')
    expect(guestHtml).not.toContain('写观点')
    expect(guestHtml).not.toContain('title="在这张引文图下发起新问题"')
    expect(guestHtml).not.toContain('发起第一个问题')
    expect(guestHtml).not.toContain('>设置<')
    expect(guestHtml).not.toContain('关注引文图')
  })
})
