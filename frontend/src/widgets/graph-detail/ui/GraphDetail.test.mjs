import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToastProvider } from '../../../shared/ui/toast/Toast.tsx'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import { GraphHeader } from '../../../entities/graph/ui/GraphHeader.tsx'
import { problemKeys } from '../../../entities/problem/api/problems.ts'
import { ActionGraphLegend, ActionGraphLegendHover } from '../../../entities/action/ui/ActionGraphLegend.tsx'
import { ActionDetail } from '../../action-detail/ui/ActionDetail.tsx'
import { GraphDetail } from './GraphDetail.tsx'
import { GraphExploreModal } from './GraphExploreModal.tsx'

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
    const writeExprPos = html.indexOf('写观点')
    const searchPos = html.indexOf('placeholder="搜索观点标题或正文"')
    const sortSelectPos = html.indexOf('title="观点排序"')

    expect(exprTabPos).toBeGreaterThan(-1)
    expect(settingsPos).toBeGreaterThan(exprTabPos)
    expect(writeExprPos).toBeGreaterThan(settingsPos)
    expect(searchPos).toBeGreaterThan(writeExprPos)
    expect(sortSelectPos).toBeGreaterThan(searchPos)
    // 观点 Tab 仅显示「写观点」，不将「发起问题」同时挤在右侧顶栏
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

  test('renders embedded ProblemDetail inside right scrollable pane when externalFocus specifies problemUuid', () => {
    const client = new QueryClient()
    client.setQueryData(problemKeys.detail('prob-1'), {
      uuid: 'prob-1',
      graphUuid: 'graph-1',
      graphTitle: graph.title,
      authorUuid: 'user-1',
      author: { uuid: 'user-1', name: '乔', avatar: '' },
      title: '如何稳定炒出浓郁番茄底',
      ruleText: '请结合真实下锅记录说明关键变量。',
      answerCount: 0,
      bestGeneration: 0,
      version: 1,
      createdAt: '2026-12-01T09:00:00+08:00',
      updatedAt: '2026-12-01T09:00:00+08:00',
      lastActivityAt: '2026-12-01T09:00:00+08:00',
    })
    client.setQueryData(problemKeys.answers('prob-1', 1), {
      items: [],
      total: 0,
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

  test('GraphExploreModal stays unmounted when closed', () => {
    const closedHtml = renderToStaticMarkup(createElement(GraphExploreModal, {
      open: false,
      onClose() {},
      graph,
      actions,
      users,
      highlightedPath: [],
      selectedId: 'node-1',
      background: { pattern: 'dots', density: 'subtle' },
      focusRequest: 0,
      locateRequest: 0,
      detailsVisible: true,
      readingKey: 'node:node-1:objective',
      readingPane: createElement('div', null, '节点详情'),
      onCreateAction() {},
      onClearHighlight() {},
      onSelectNode() {},
    }))
    expect(closedHtml).toBe('')
  })

  test('ActionDetail allows continuing action without expression and editing expression anytime, while legend marks expressions', () => {
    const bareNode = {
      uuid: 'node-bare',
      graphUuid: 'graph-1',
      number: 2,
      authorUuid: 'user-1',
      title: '直接去煮面',
      markdown: '直接去煮面。',
      images: [],
      conversation: [],
      createdAt: '2026-12-02T08:30:00+08:00',
    }
    const bareObjectiveHtml = renderToStaticMarkup(createElement(
      TooltipProvider,
      null,
      createElement(ActionDetail, {
        node: bareNode,
        actions: [bareNode],
        users,
        isHighlightTip: false,
        onHighlight() {},
        onHide() {},
        onLocate() {},
        recordMode: 'objective',
        onModeChange() {},
        onOpenArchive() {},
        onContinue() {},
        onSelect() {},
        onEditAction() {},
        onEditExpression() {},
        isAuthor: true,
      }),
    ))
    expect(bareObjectiveHtml).toContain('接续行动')
    expect(bareObjectiveHtml).toContain('修改行动')
    expect(bareObjectiveHtml).not.toContain('表达发布后，节点才能被接续')

    const guestObjectiveHtml = renderToStaticMarkup(createElement(
      TooltipProvider,
      null,
      createElement(ActionDetail, {
        node: bareNode,
        actions: [bareNode],
        users,
        isHighlightTip: false,
        onHighlight() {},
        onHide() {},
        onLocate() {},
        recordMode: 'objective',
        onModeChange() {},
        onOpenArchive() {},
        onContinue() {},
        onSelect() {},
        onEditAction() {},
        onEditExpression() {},
        isAuthor: false,
      }),
    ))
    expect(guestObjectiveHtml).toContain('接续行动')
    expect(guestObjectiveHtml).not.toContain('修改行动')
    expect(guestObjectiveHtml).toContain('data-empty="true"')
    expect(guestObjectiveHtml).toContain('title="暂无观点"')
    expect(guestObjectiveHtml).toContain('text-muted/45')
    expect(guestObjectiveHtml).not.toContain('>暂无<')
    expect(guestObjectiveHtml).not.toContain('title="含表达"')
    expect(guestObjectiveHtml).not.toContain('rounded-full bg-signal')

    const emptyExpressionHtml = renderToStaticMarkup(createElement(
      TooltipProvider,
      null,
      createElement(ActionDetail, {
        node: bareNode,
        actions: [bareNode],
        users,
        isHighlightTip: false,
        onHighlight() {},
        onHide() {},
        onLocate() {},
        recordMode: 'expression',
        onModeChange() {},
        onOpenArchive() {},
        onContinue() {},
        onSelect() {},
        onEditAction() {},
        onEditExpression() {},
        isAuthor: true,
      }),
    ))
    expect(emptyExpressionHtml).toContain('暂无观点，可随时通过 AI 生成。')
    expect(emptyExpressionHtml.match(/>生成观点</g)?.length).toBe(1)
    expect(emptyExpressionHtml).toContain('data-empty="true"')
    expect(emptyExpressionHtml).toContain('title="暂无观点"')
    expect(emptyExpressionHtml).not.toContain('>暂无<')
    expect(emptyExpressionHtml).not.toContain('title="含表达"')
    expect(emptyExpressionHtml).not.toContain('rounded-full bg-signal')

    const stanceClient = new QueryClient()
    const continuedExpressionHtml = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client: stanceClient },
      createElement(
        TooltipProvider,
        null,
        createElement(ActionDetail, {
          node: actions[0],
          actions,
          users,
          isHighlightTip: false,
          onHighlight() {},
          onHide() {},
          onLocate() {},
          recordMode: 'expression',
          onModeChange() {},
          onOpenArchive() {},
          onContinue() {},
          onSelect() {},
          onEditExpression() {},
          onClearExpression() {},
          isAuthor: true,
        }),
      ),
    ))
    expect(continuedExpressionHtml).toContain('修改观点')
    expect(continuedExpressionHtml).not.toContain('title="含观点"')
    expect(continuedExpressionHtml).not.toContain('rounded-full bg-signal')
    expect(continuedExpressionHtml).not.toContain('data-empty="true"')
    expect(continuedExpressionHtml).toContain('表态与说明')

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
