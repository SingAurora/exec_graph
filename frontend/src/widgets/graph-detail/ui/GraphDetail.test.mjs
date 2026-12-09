import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToastProvider } from '../../../shared/ui/toast/Toast.tsx'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import { GraphHeader } from '../../../entities/graph/ui/GraphHeader.tsx'
import { ActionGraphLegend } from '../../../entities/action/ui/ActionGraphLegend.tsx'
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

describe('GraphDetail natural scroll & floating explore modal', () => {
  test('renders 4 document tabs on the left, standalone 探索 button on the right, two-row search, and sticky aside', () => {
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
    const exploreBtnPos = html.indexOf('title="打开悬浮画布探索节点关系"')
    const secondRowPos = html.indexOf('mt-3 grid grid-cols-[minmax(0,1fr)_220px]')
    const searchPos = html.indexOf('placeholder="搜索表达标题或正文"')
    const sortSelectPos = html.indexOf('title="表达排序"')

    expect(exprTabPos).toBeGreaterThan(-1)
    expect(settingsPos).toBeGreaterThan(exprTabPos)
    expect(exploreBtnPos).toBeGreaterThan(settingsPos)
    expect(secondRowPos).toBeGreaterThan(exploreBtnPos)
    expect(searchPos).toBeGreaterThan(secondRowPos)
    expect(sortSelectPos).toBeGreaterThan(searchPos)
    expect(html).toContain('最新发布')
    expect(html).toContain('!h-10 !min-w-[104px]')

    const tablistHtml = html.match(/<div role="tablist"[\s\S]*?<\/div>/)?.[0] ?? ''
    expect(tablistHtml).not.toContain('探索')
    expect(tablistHtml).toContain('问题')
    expect(html).not.toContain('-trigger-explore"')
    expect(html).toContain('sticky top-[var(--graph-sticky-top)]')
    expect(html).toContain('data-tooltip="1 人参与"')
    expect(html).toContain('data-tooltip="1 条表达"')
    expect(html).toContain('data-tooltip="0 条引用"')
    expect(html).toContain('data-tooltip="1 条行动"')
    expect(html).not.toContain('图主')
    expect(html).toContain('最近活跃')
    expect(html).toContain('h-10 w-full px-3')
    expect(html).not.toContain('重新铺满')
    expect(html).not.toContain('在此滚动页面')
    expect(html).not.toContain('overflow-y-auto overscroll-contain pr-2')
    expect(html).not.toContain('创建行动')
  })

  test('renders 创建行动 in GraphHeader only when the graph has no nodes', () => {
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
    expect(html).toContain('创建行动')
  })

  test('GraphHeader renders separated 5:1 banner and paper footer with rounded-square graph avatar', () => {
    const fullHtml = renderToStaticMarkup(createElement(GraphHeader, {
      graph,
      participantCount: 3,
      expressionCount: 5,
      citationCount: 2,
      actionCount: 8,
      lastActionAt: '2026-12-01T08:30:00+08:00',
      actions: createElement('button', { type: 'button' }, '创建行动'),
    }))
    expect(fullHtml).toContain('aspect-[5/1]')
    expect(fullHtml).toContain('<img ')
    expect(fullHtml).toContain('size-[72px] rounded-[16px]')
    expect(fullHtml).toContain('一锅番茄面的复盘与引用')
    expect(fullHtml).toContain('data-tooltip="3 人参与"')
    expect(fullHtml).toContain('data-tooltip="5 条表达"')
    expect(fullHtml).toContain('data-tooltip="2 条引用"')
    expect(fullHtml).toContain('data-tooltip="8 条行动"')
    expect(fullHtml).not.toContain('图主')
    expect(fullHtml).not.toContain('border-b border-line')
    expect(fullHtml).toContain('最近活跃')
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
      showLegend: true,
      background: { pattern: 'dots', density: 'subtle' },
      focusRequest: 0,
      locateRequest: 0,
      detailsVisible: true,
      readingKey: 'node:node-1:objective',
      readingPane: createElement('div', null, '节点详情'),
      onCreateAction() {},
      onClearHighlight() {},
      onSelectNode() {},
      onSelectReference() {},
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
    expect(guestObjectiveHtml).toContain('title="暂无表达"')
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
    expect(emptyExpressionHtml).toContain('暂无表达，可随时通过 AI 生成。')
    expect(emptyExpressionHtml.match(/>生成表达</g)?.length).toBe(1)
    expect(emptyExpressionHtml).toContain('data-empty="true"')
    expect(emptyExpressionHtml).toContain('title="暂无表达"')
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
    expect(continuedExpressionHtml).toContain('修改表达')
    expect(continuedExpressionHtml).not.toContain('title="含表达"')
    expect(continuedExpressionHtml).not.toContain('rounded-full bg-signal')
    expect(continuedExpressionHtml).not.toContain('data-empty="true"')
    expect(continuedExpressionHtml).toContain('表态与说明')

    const legendHtml = renderToStaticMarkup(createElement(ActionGraphLegend))
    expect(legendHtml).toContain('含表达')
    expect(legendHtml).toContain('fill="var(--surface)"')
    expect(legendHtml).not.toContain('fill="var(--signal)"')
  })
})
