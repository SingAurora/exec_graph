import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ExpressionPostList } from '../../expression-list/ui/ExpressionPostList.tsx'
import { CitationList } from '../../citation-list/ui/CitationList.tsx'
import { GraphAvatar } from '../../../entities/graph/ui/GraphAvatar.tsx'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink.tsx'
import { ToastProvider } from '../../../shared/ui/toast/Toast.tsx'
import { FollowedDirectory } from './FollowedDirectory.tsx'
import { Following } from './Following.tsx'
import { MarkReadButton } from './MarkReadButton.tsx'

const makeNode = (uuid, number) => ({
  uuid,
  graphUuid: 'graph-1',
  number,
  authorUuid: 'user-1',
  title: `表达 ${number}`,
  expressionTitle: `表达 ${number}`,
  expressionMarkdown: `表达内容 ${number}`,
  markdown: `行动 ${number}`,
  images: [],
  conversation: [],
  createdAt: `2026-10-0${number}T00:00:00+08:00`,
})

describe('MarkReadButton', () => {
  test('renders lightweight button without aria attributes', () => {
    const html = renderToStaticMarkup(createElement(MarkReadButton, { onMarkRead() {} }))
    expect(html).toContain('type="button"')
    expect(html).toContain('title="标为已读"')
    expect(html).toContain('已读')
    expect(html).not.toContain('aria-')
  })

  test('renders only for unread items in ExpressionPostList without nesting buttons', () => {
    const unreadNode = makeNode('node-unread', 1)
    const readNode = makeNode('node-read', 2)
    const nodes = [unreadNode, readNode]
    const users = [{
      uuid: 'user-1',
      name: '作者甲',
      avatar: '',
      backgroundImage: '',
      bio: '',
      gender: 'unknown',
    }]
    const unreadSet = new Set(['node-unread'])

    const html = renderToStaticMarkup(createElement(ExpressionPostList, {
      nodes,
      actions: nodes,
      users,
      mode: 'expression',
      unreadNodeUuids: unreadSet,
      onExplore() {},
      renderTrailing: (node) => unreadSet.has(node.uuid)
        ? createElement(MarkReadButton, { onMarkRead() {} })
        : null,
    }))

    const unreadArticle = html.match(/<article[^>]*data-node-id="node-unread"[\s\S]*?<\/article>/)?.[0] ?? ''
    const readArticle = html.match(/<article[^>]*data-node-id="node-read"[\s\S]*?<\/article>/)?.[0] ?? ''

    expect(unreadArticle).toContain('rounded-full bg-coral')
    expect(unreadArticle).toContain('title="未读通知"')
    expect(unreadArticle).toContain('title="标为已读"')
    expect(unreadArticle).toContain('href="#profile?userUuid=user-1"')
    expect(unreadArticle.match(/<button\b/g)).toHaveLength(2)
    expect(unreadArticle.match(/<\/button>/g)).toHaveLength(2)
    expect(unreadArticle).not.toMatch(/<button\b[^>]*>(?:(?!<\/button>)[\s\S])*<button\b/)

    expect(readArticle).not.toContain('title="未读通知"')
    expect(readArticle).not.toContain('title="标为已读"')
    expect(readArticle.match(/<button\b/g)).toHaveLength(1)
  })

  test('renders graph avatar and title in header and author with user icon and time in footer when renderPrimary is provided', () => {
    const unreadNode = makeNode('node-unread', 1)
    const readNode = makeNode('node-read', 2)
    const nodes = [unreadNode, readNode]
    const users = [{
      uuid: 'user-1',
      name: '作者甲',
      avatar: '',
      backgroundImage: '',
      bio: '',
      gender: 'unknown',
    }]
    const unreadSet = new Set(['node-unread'])

    const html = renderToStaticMarkup(createElement(ExpressionPostList, {
      nodes,
      actions: nodes,
      users,
      mode: 'expression',
      unreadNodeUuids: unreadSet,
      onExplore() {},
      renderPrimary: () => createElement('button', { type: 'button' }, [
        createElement(GraphAvatar, { key: 'avatar', graph: { title: '番茄面复盘', avatar: '' }, size: 'inline' }),
        createElement('strong', { key: 'title' }, '番茄面复盘'),
      ]),
      renderTrailing: (node) => unreadSet.has(node.uuid)
        ? createElement(MarkReadButton, { onMarkRead() {} })
        : null,
    }))

    expect(html).toContain('divide-y divide-line/60')
    expect(html).toContain('py-5')
    expect(html).not.toContain('px-2 py-5')
    expect(html).not.toContain('hover:bg-soft')
    expect(html).toContain('group-hover:text-signal')
    expect(html).toContain('group-hover:text-ink')

    const unreadArticle = html.match(/<article[^>]*data-node-id="node-unread"[\s\S]*?<\/article>/)?.[0] ?? ''
    const readArticle = html.match(/<article[^>]*data-node-id="node-read"[\s\S]*?<\/article>/)?.[0] ?? ''

    expect(unreadArticle.indexOf('番茄面复盘')).toBeGreaterThan(-1)
    expect(unreadArticle.indexOf('番茄面复盘')).toBeLessThan(unreadArticle.indexOf('表达内容 1'))
    expect(unreadArticle.indexOf('表达内容 1')).toBeLessThan(unreadArticle.indexOf('作者甲'))
    expect(unreadArticle.indexOf('作者甲')).toBeLessThan(unreadArticle.indexOf('<time'))
    expect(unreadArticle).toContain('lucide-user-round')
    expect(unreadArticle).toContain('size-7')
    expect(unreadArticle).toContain('line-clamp-3')
    expect(unreadArticle).not.toContain('line-clamp-2')
    expect(unreadArticle).toContain('次被引用')
    expect(unreadArticle).toContain('title="标为已读"')
    expect(unreadArticle).toContain('href="#profile?userUuid=user-1"')
    expect(unreadArticle.match(/<button\b/g)).toHaveLength(3)
    expect(unreadArticle).not.toMatch(/<button\b[^>]*>(?:(?!<\/button>)[\s\S])*<button\b/)

    expect(readArticle.indexOf('番茄面复盘')).toBeLessThan(readArticle.indexOf('表达内容 2'))
    expect(readArticle.indexOf('表达内容 2')).toBeLessThan(readArticle.indexOf('作者甲'))
    expect(readArticle.indexOf('作者甲')).toBeLessThan(readArticle.indexOf('<time'))
    expect(readArticle).toContain('lucide-user-round')
    expect(readArticle).toContain('line-clamp-3')
    expect(readArticle).not.toContain('title="标为已读"')
    expect(readArticle.match(/<button\b/g)).toHaveLength(2)
  })

  test('renders action-first citation header before indented stance opinion and hides citation counts sitewide', () => {
    const titledSource = { ...makeNode('node-source-titled', 1), code: 'A1b2C3', authorUuid: 'user-1', expressionTitle: '先炖还是先炒', expressionMarkdown: '源表达正文', citationCount: 5 }
    const untitledSource = { ...makeNode('node-source-untitled', 2), code: 'B2c3D4', authorUuid: 'user-1', title: '', expressionTitle: '', expressionMarkdown: '无标题源表达正文' }
    const unreadTarget = { ...makeNode('node-target-unread', 3), code: 'D4e5F6', authorUuid: 'user-2' }
    const adoptTarget = { ...makeNode('node-target-adopt', 4), code: 'G7h8J9', authorUuid: 'user-2' }
    const rejectTarget = { ...makeNode('node-target-reject', 5), code: 'K1m2N3', authorUuid: 'user-2' }
    const users = [
      { uuid: 'user-1', name: '作者甲', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
      { uuid: 'user-2', name: '作者乙', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
    ]
    const references = [
      {
        uuid: 'node-source-titled:node-target-unread',
        source: titledSource,
        target: unreadTarget,
        sameAuthor: false,
        incorporated: true,
        isCitation: true,
        stance: 'doubt',
        opinion: '我觉得先炒番茄出沙更容易挂汁',
        snapshot: '直接下锅炖也能出浓郁汤底',
      },
      {
        uuid: 'node-source-untitled:node-target-adopt',
        source: untitledSource,
        target: adoptTarget,
        sameAuthor: false,
        incorporated: true,
        isCitation: true,
        stance: 'adopt',
        opinion: '',
        snapshot: '只放一点盐就够提鲜了',
      },
      {
        uuid: 'node-source-titled:node-target-reject',
        source: titledSource,
        target: rejectTarget,
        sameAuthor: false,
        incorporated: true,
        isCitation: true,
        stance: 'reject',
        opinion: '不炒直接煮番茄皮还是会发硬',
        snapshot: '直接下锅炖也能出浓郁汤底',
      },
    ]
    const unreadTargets = new Set(['node-target-unread'])

    const html = renderToStaticMarkup(createElement(CitationList, {
      references,
      users,
      active: true,
      infinite: false,
      unreadTargetUuids: unreadTargets,
      onExplore() {},
      onOpenSource() {},
      renderContext: () => createElement(GraphContextLink, { id: 'graph-1', title: '番茄面复盘', onOpen() {} }),
      renderTrailing: (reference) => unreadTargets.has(reference.target.uuid)
        ? createElement(MarkReadButton, { onMarkRead() {} })
        : null,
    }))

    expect(html).toContain('divide-y divide-line/60')
    expect(html).toContain('py-4')
    expect(html).not.toContain('px-2 py-5')
    expect(html).not.toContain('hover:bg-soft')
    expect(html).not.toContain('<blockquote')
    expect(html).not.toContain('共被')
    expect(html).not.toContain('line-clamp-2 block')

    const doubtArticle = html.match(/<article[^>]*data-reference-id="node-source-titled:node-target-unread"[\s\S]*?<\/article>/)?.[0] ?? ''
    const adoptArticle = html.match(/<article[^>]*data-reference-id="node-source-untitled:node-target-adopt"[\s\S]*?<\/article>/)?.[0] ?? ''
    const rejectArticle = html.match(/<article[^>]*data-reference-id="node-source-titled:node-target-reject"[\s\S]*?<\/article>/)?.[0] ?? ''

    // 质疑条目：第一行展示“作者乙 质疑 了 作者甲 的观点”，其下以「理由」标签标明引用理由，再成对列出引用方与被引用观点
    expect(doubtArticle).toContain('的观点')
    expect(doubtArticle).toContain('>理由<')
    expect(doubtArticle).toContain('引用方 · 作者乙：')
    expect(doubtArticle).toContain('被引用 · 作者甲：')
    expect(doubtArticle).toContain('title="查看引用方观点"')
    expect(doubtArticle).toContain('title="查看被引用观点：先炖还是先炒"')
    const pAuthorTarget = doubtArticle.indexOf('作者乙')
    const pStance = doubtArticle.indexOf('质疑')
    const pLe = doubtArticle.indexOf('>了<')
    const pAuthorSource = doubtArticle.indexOf('作者甲')
    const pReasonTag = doubtArticle.indexOf('>理由<')
    const pOpinion = doubtArticle.indexOf('我觉得先炒番茄出沙更容易挂汁')
    const pTargetRole = doubtArticle.indexOf('引用方 · 作者乙：')
    const pSourceRole = doubtArticle.indexOf('被引用 · 作者甲：')
    const pSourceTitle = doubtArticle.indexOf('先炖还是先炒')
    const pGraph = doubtArticle.indexOf('番茄面复盘')
    const pTime = doubtArticle.indexOf('<time')
    expect(pAuthorTarget).toBeGreaterThan(-1)
    expect(pAuthorTarget).toBeLessThan(pStance)
    expect(pStance).toBeLessThan(pLe)
    expect(pLe).toBeLessThan(pAuthorSource)
    expect(pAuthorSource).toBeLessThan(pReasonTag)
    expect(pReasonTag).toBeLessThan(pOpinion)
    expect(pOpinion).toBeLessThan(pTargetRole)
    expect(pTargetRole).toBeLessThan(pSourceRole)
    expect(pSourceRole).toBeLessThan(pSourceTitle)
    expect(pSourceTitle).toBeLessThan(pGraph)
    expect(pGraph).toBeLessThan(pTime)
    expect(doubtArticle).not.toContain('border-l-2')
    expect(doubtArticle).not.toContain('bg-soft/65')
    expect(doubtArticle).toContain('line-clamp-2')
    expect(doubtArticle).toContain('hover:text-signal')
    expect(doubtArticle).not.toContain('group-hover:text-signal')
    expect(doubtArticle).toContain('group-hover:text-ink')
    expect(doubtArticle).not.toContain('直接下锅炖也能出浓郁汤底')
    expect(doubtArticle).not.toContain('>A1b2C3 → D4e5F6<')
    expect(doubtArticle).not.toContain('title="这是观点之间的引用"')
    expect(doubtArticle).toContain('rounded-full bg-coral')
    expect(doubtArticle).toContain('title="未读通知"')
    expect(doubtArticle).toContain('title="标为已读"')
    expect(doubtArticle).not.toMatch(/<button\b[^>]*>(?:(?!<\/button>)[\s\S])*<button\b/)

    // 认可条目（无观点、无标题）：无标题快照在浅底引用条只渲染一次，不渲染理由段落
    expect(adoptArticle).toContain('hover:text-signal')
    expect(adoptArticle).toContain('title="查看被引用观点：只放一点盐就够提鲜了"')
    expect(adoptArticle.match(/>只放一点盐就够提鲜了</g)).toHaveLength(1)
    expect(adoptArticle).toContain('番茄面复盘')
    expect(adoptArticle).not.toContain('border-l-2')
    expect(adoptArticle).not.toContain('>B2c3D4 → G7h8J9<')
    expect(adoptArticle).not.toContain('title="这是观点之间的引用"')
    expect(adoptArticle).not.toContain('title="未读通知"')
    expect(adoptArticle).not.toContain('title="标为已读"')
    expect(adoptArticle).not.toMatch(/<button\b[^>]*>(?:(?!<\/button>)[\s\S])*<button\b/)

    // 反对条目：徽章保留 coral，正文无左竖线
    expect(rejectArticle).toContain('border-coral/30 text-coral')
    expect(rejectArticle).not.toContain('border-l-2')
    expect(rejectArticle).toContain('不炒直接煮番茄皮还是会发硬')
  })

  test('aligns Following header and list widths without pr-2 or px-2 offsets', () => {
    const users = [
      { uuid: 'user-1', name: '作者甲', avatar: '', backgroundImage: '', bio: '简介', gender: 'unknown' },
    ]
    const graphs = [
      { uuid: 'graph-1', title: '番茄面复盘', description: '行动图说明', avatar: '', createdAt: '2026-10-01T00:00:00+08:00' },
    ]

    const graphDirectoryHtml = renderToStaticMarkup(createElement(
      ToastProvider,
      null,
      createElement(FollowedDirectory, {
        kind: 'graphs',
        graphs,
        users,
        actions: [],
        onOpenGraph() {},
        onSetGraphFollow: () => true,
        onSetUserFollow: () => true,
        followingGraphUuids: ['graph-1'],
        followingUserUuids: ['user-1'],
      }),
    ))
    expect(graphDirectoryHtml).toContain('py-4')
    expect(graphDirectoryHtml).not.toContain('px-2 py-4')
    expect(graphDirectoryHtml).toContain('data-state="closed"')

    const userDirectoryHtml = renderToStaticMarkup(createElement(
      ToastProvider,
      null,
      createElement(FollowedDirectory, {
        kind: 'users',
        graphs,
        users,
        actions: [],
        onOpenGraph() {},
        onSetGraphFollow: () => true,
        onSetUserFollow: () => true,
        followingGraphUuids: ['graph-1'],
        followingUserUuids: ['user-1'],
      }),
    ))
    expect(userDirectoryHtml).toContain('py-4')
    expect(userDirectoryHtml).not.toContain('px-2 py-4')

    const followingHtml = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(
        ToastProvider,
        null,
        createElement(Following, {
          scope: 'user-1',
          sources: { userUuids: ['user-1'], graphUuids: ['graph-1'], problemUuids: [], users },
          active: false,
          onOpenGraph() {},
          onOpenProblem() {},
          onOpenNode() {},
          onSetGraphFollow: () => true,
          onSetUserFollow: () => true,
        }),
      ),
    ))
    expect(followingHtml).not.toContain('overflow-y-auto overscroll-contain pr-2')
    const readAllPos = followingHtml.indexOf('全部已读')
    const scrollPos = followingHtml.indexOf('overflow-y-auto overscroll-contain list-scroll')
    const panelPos = followingHtml.indexOf('outline-none data-[state=inactive]:hidden')
    expect(readAllPos).toBeGreaterThan(-1)
    expect(scrollPos).toBeGreaterThan(readAllPos)
    expect(panelPos).toBeGreaterThan(scrollPos)
    const tabs = [...followingHtml.matchAll(/<button[^>]*data-orientation="horizontal"[^>]*>[\s\S]*?<\/button>/g)]
    expect(tabs.map(([markup]) => markup.replace(/<[^>]+>/g, '').replace(/\d+$/, ''))).toEqual(['观点', '引用', '问题', '用户', '引文图'])
  })

  test('hides footer metrics in ExpressionPostList and leaves citation search text unhighlighted', () => {
    const sourceNode = { ...makeNode('node-source', 1), authorUuid: 'user-1', expressionTitle: '源表达标题', expressionMarkdown: '这里藏着出沙秘诀', citationCount: 4 }
    const targetNode = { ...makeNode('node-target', 2), authorUuid: 'user-2', citationCount: 1 }
    const users = [
      { uuid: 'user-1', name: '作者甲', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
      { uuid: 'user-2', name: '作者乙', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
    ]
    const defaultPostHtml = renderToStaticMarkup(createElement(ExpressionPostList, {
      nodes: [targetNode],
      actions: [sourceNode, targetNode],
      users,
      mode: 'expression',
      onExplore() {},
    }))
    expect(defaultPostHtml).toContain('pointer-events-auto')
    expect(defaultPostHtml).toContain('data-state="closed"')
    expect(defaultPostHtml).toContain('data-tooltip="1 次被引用"')
    expect(defaultPostHtml).not.toContain('font-medium text-ink" data-tooltip="1 次被引用"')
    expect(defaultPostHtml).toContain('data-tooltip="1 次行动支撑"')
    expect(defaultPostHtml).not.toContain('title="1 次被引用"')
    expect(defaultPostHtml).not.toContain('个赞')
    expect(defaultPostHtml).not.toContain('条评论')

    const postHtml = renderToStaticMarkup(createElement(ExpressionPostList, {
      nodes: [targetNode],
      actions: [sourceNode, targetNode],
      users,
      mode: 'expression',
      showMetrics: false,
      onExplore() {},
    }))
    expect(postHtml).toContain('作者乙')
    expect(postHtml).not.toContain('次被引用')
    expect(postHtml).not.toContain('个赞')
    expect(postHtml).not.toContain('条评论')
    expect(postHtml).not.toContain('次行动支撑')

    const citationHtml = renderToStaticMarkup(createElement(CitationList, {
      references: [{
        uuid: 'node-source:node-target',
        source: sourceNode,
        target: targetNode,
        sameAuthor: false,
        incorporated: true,
        isCitation: true,
        stance: 'adopt',
        opinion: '认同写法',
        snapshot: '这里藏着出沙秘诀',
      }],
      users,
      active: true,
      infinite: false,
      searchQuery: '出沙',
      onExplore() {},
    }))
    expect(citationHtml).toContain('作者乙')
    expect(citationHtml).toContain('源表达标题')
    expect(citationHtml).not.toContain('原文命中：')
    expect(citationHtml).not.toContain('<mark class="rounded-sm bg-signal-soft text-signal">出沙</mark>')
    expect(citationHtml).not.toContain('共被')
  })

  test('distinguishes unfiltered empty list, stance-filtered empty result, and keyword-search empty result in CitationList', () => {
    const unfilteredHtml = renderToStaticMarkup(createElement(CitationList, {
      references: [],
      users: [],
      active: true,
      infinite: false,
      onExplore() {},
    }))
    expect(unfilteredHtml).toContain('暂无数据')

    const stanceEmptyHtml = renderToStaticMarkup(createElement(CitationList, {
      references: [],
      users: [],
      active: true,
      infinite: false,
      filtered: true,
      onExplore() {},
    }))
    expect(stanceEmptyHtml).toContain('没有找到匹配的引用')
    expect(stanceEmptyHtml).toContain('试试切换其他筛选条件')

    const keywordEmptyHtml = renderToStaticMarkup(createElement(CitationList, {
      references: [],
      users: [],
      active: true,
      infinite: false,
      searchQuery: '不存在的昵称',
      filtered: true,
      onExplore() {},
    }))
    expect(keywordEmptyHtml).toContain('没有找到匹配的引用')
    expect(keywordEmptyHtml).toContain('换个关键词试试')
  })
})
