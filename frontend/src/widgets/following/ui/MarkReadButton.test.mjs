import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ActionPostList } from '../../action-posts/ui/ActionPostList.tsx'
import { CitationList } from '../../citation-list/ui/CitationList.tsx'
import { GraphAvatar } from '../../../entities/graph/ui/GraphAvatar.tsx'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink.tsx'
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

  test('renders only for unread items in ActionPostList without nesting buttons', () => {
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

    const html = renderToStaticMarkup(createElement(ActionPostList, {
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

    expect(unreadArticle).toContain('title="标为已读"')
    expect(unreadArticle.match(/<button\b/g)).toHaveLength(3)
    expect(unreadArticle.match(/<\/button>/g)).toHaveLength(3)
    expect(unreadArticle).not.toMatch(/<button\b[^>]*>(?:(?!<\/button>)[\s\S])*<button\b/)

    expect(readArticle).not.toContain('title="标为已读"')
    expect(readArticle.match(/<button\b/g)).toHaveLength(2)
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

    const html = renderToStaticMarkup(createElement(ActionPostList, {
      nodes,
      actions: nodes,
      users,
      mode: 'expression',
      unreadNodeUuids: unreadSet,
      summaryLines: 3,
      onExplore() {},
      renderPrimary: () => createElement('button', { type: 'button' }, [
        createElement(GraphAvatar, { key: 'avatar', graph: { title: '番茄面复盘', avatar: '' }, size: 'inline' }),
        createElement('strong', { key: 'title' }, '番茄面复盘'),
      ]),
      renderTrailing: (node) => unreadSet.has(node.uuid)
        ? createElement(MarkReadButton, { onMarkRead() {} })
        : null,
    }))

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
    expect(unreadArticle).toContain('title="标为已读"')
    expect(unreadArticle.match(/<button\b/g)).toHaveLength(4)
    expect(unreadArticle).not.toMatch(/<button\b[^>]*>(?:(?!<\/button>)[\s\S])*<button\b/)

    expect(readArticle.indexOf('番茄面复盘')).toBeLessThan(readArticle.indexOf('表达内容 2'))
    expect(readArticle.indexOf('表达内容 2')).toBeLessThan(readArticle.indexOf('作者甲'))
    expect(readArticle.indexOf('作者甲')).toBeLessThan(readArticle.indexOf('<time'))
    expect(readArticle).toContain('lucide-user-round')
    expect(readArticle).toContain('line-clamp-3')
    expect(readArticle).not.toContain('title="标为已读"')
    expect(readArticle.match(/<button\b/g)).toHaveLength(3)
  })

  test('renders graph context and hides node codes and type badge in CitationList when configured', () => {
    const sourceNode = { ...makeNode('node-source', 1), code: 'A1b2C3', authorUuid: 'user-1', expressionTitle: '被引用表达', expressionMarkdown: '源表达正文' }
    const unreadTarget = { ...makeNode('node-target-unread', 2), code: 'D4e5F6', authorUuid: 'user-2' }
    const readTarget = { ...makeNode('node-target-read', 3), code: 'G7h8J9', authorUuid: 'user-2' }
    const users = [
      { uuid: 'user-1', name: '作者甲', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
      { uuid: 'user-2', name: '作者乙', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
    ]
    const references = [
      {
        uuid: 'node-source:node-target-unread',
        source: sourceNode,
        target: unreadTarget,
        sameAuthor: false,
        incorporated: true,
        isCitation: true,
        stance: 'doubt',
        opinion: '我的质疑观点',
        snapshot: '源表达正文',
      },
      {
        uuid: 'node-source:node-target-read',
        source: sourceNode,
        target: readTarget,
        sameAuthor: false,
        incorporated: true,
        isCitation: true,
        stance: 'adopt',
        opinion: '认可观点',
        snapshot: '源表达正文',
      },
    ]
    const unreadTargets = new Set(['node-target-unread'])

    const html = renderToStaticMarkup(createElement(CitationList, {
      references,
      users,
      active: true,
      infinite: false,
      showNodeCodes: false,
      showTypeBadge: false,
      unreadTargetUuids: unreadTargets,
      onExplore() {},
      renderContext: () => createElement(GraphContextLink, { id: 'graph-1', title: '番茄面复盘', onOpen() {} }),
      renderTrailing: (reference) => unreadTargets.has(reference.target.uuid)
        ? createElement(MarkReadButton, { onMarkRead() {} })
        : null,
    }))

    const unreadArticle = html.match(/<article[^>]*data-reference-id="node-source:node-target-unread"[\s\S]*?<\/article>/)?.[0] ?? ''
    const readArticle = html.match(/<article[^>]*data-reference-id="node-source:node-target-read"[\s\S]*?<\/article>/)?.[0] ?? ''

    expect(unreadArticle).toContain('番茄面复盘')
    expect(unreadArticle).not.toContain('>A1b2C3 → D4e5F6<')
    expect(unreadArticle).not.toContain('title="这是表达之间的引用"')
    expect(unreadArticle).toContain('title="标为已读"')
    expect(unreadArticle).not.toMatch(/<button\b[^>]*>(?:(?!<\/button>)[\s\S])*<button\b/)

    expect(readArticle).toContain('番茄面复盘')
    expect(readArticle).not.toContain('>A1b2C3 → G7h8J9<')
    expect(readArticle).not.toContain('title="这是表达之间的引用"')
    expect(readArticle).not.toContain('title="标为已读"')
  })
})
