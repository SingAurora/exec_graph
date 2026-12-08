import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import { expressionStanceKeys } from '../api/stances.ts'
import { canSubmitExpressionStance, EXPRESSION_STANCE_OPINION_LIMIT, hasUserExpressionCitation } from '../model/rules.ts'
import { ExpressionStanceSection } from './ExpressionStanceSection.tsx'

describe('ExpressionStanceSection', () => {
  test('renders stance summary counts and guest prompt when signed out', () => {
    const client = new QueryClient()
    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        TooltipProvider,
        null,
        createElement(ExpressionStanceSection, { nodeUuid: 'node-1' }),
      ),
    ))

    expect(html).toContain('表态与说明')
    expect(html).toContain('认可 0')
    expect(html).toContain('质疑 0')
    expect(html).toContain('反对 0')
    expect(html).toContain('登录后可对这条表达发表认可、质疑或反对表态')
  })

  test('renders 256-char capped textarea, unified placeholder without bottom duplicate hint, and collapses empty opinion paragraphs', () => {
    const client = new QueryClient()
    client.setQueryData(expressionStanceKeys.list('node-1'), {
      counts: { adopt: 1, doubt: 1, reject: 0 },
      items: [
        {
          uuid: 'stance-1',
          nodeUuid: 'node-1',
          userUuid: 'user-a',
          author: { uuid: 'user-a', name: '乔', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
          stance: 'adopt',
          opinion: '',
          createdAt: '2026-12-08T07:00:00+08:00',
          updatedAt: '2026-12-08T07:00:00+08:00',
        },
        {
          uuid: 'stance-2',
          nodeUuid: 'node-1',
          userUuid: 'user-b',
          author: { uuid: 'user-b', name: '林深', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
          stance: 'doubt',
          opinion: '需要补做一组冷水下锅对照',
          createdAt: '2026-12-08T07:10:00+08:00',
          updatedAt: '2026-12-08T07:10:00+08:00',
        },
      ],
    })

    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        TooltipProvider,
        null,
        createElement(ExpressionStanceSection, { nodeUuid: 'node-1', viewer: { uuid: 'me' } }),
      ),
    ))

    expect(html).toContain('maxLength="256"')
    expect(html).toContain('max-h-36')
    expect(html).toContain('resize-none')
    expect(html).toContain('0/256')
    expect(html).toContain('placeholder="写明理由（选填）"')
    expect(html).not.toContain('认可可直接发表')
    expect(html).toMatch(/<button class="primary-button" type="submit">发表表态<\/button>/)
    expect(html).toContain('乔')
    expect(html).toContain('需要补做一组冷水下锅对照')
    expect(html.match(/mt-1\.5 whitespace-pre-wrap/g)?.length).toBe(1)
  })

  test('hides stance form for expression author while keeping summary and reader stances', () => {
    const client = new QueryClient()
    client.setQueryData(expressionStanceKeys.list('node-1'), {
      counts: { adopt: 1, doubt: 0, reject: 0 },
      items: [
        {
          uuid: 'stance-1',
          nodeUuid: 'node-1',
          userUuid: 'user-a',
          author: { uuid: 'user-a', name: '乔', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
          stance: 'adopt',
          opinion: '结论扎实',
          createdAt: '2026-12-08T07:00:00+08:00',
          updatedAt: '2026-12-08T07:00:00+08:00',
        },
      ],
    })

    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        TooltipProvider,
        null,
        createElement(ExpressionStanceSection, { nodeUuid: 'node-1', viewer: { uuid: 'me' }, isAuthor: true }),
      ),
    ))

    expect(html).toContain('表态与说明')
    expect(html).toContain('认可 1')
    expect(html).toContain('结论扎实')
    expect(html).not.toContain('<form')
    expect(html).not.toContain('<textarea')
    expect(html).not.toContain('登录后可对这条表达发表')
  })

  test('canSubmitExpressionStance treats opinion as optional for adopt/doubt/reject and enforces 256-rune limit', () => {
    expect(EXPRESSION_STANCE_OPINION_LIMIT).toBe(256)
    expect(canSubmitExpressionStance({ stance: 'adopt', opinion: '   ' })).toBe(true)
    expect(canSubmitExpressionStance({ stance: 'doubt', opinion: '   ' })).toBe(true)
    expect(canSubmitExpressionStance({ stance: 'reject', opinion: '' })).toBe(true)
    expect(canSubmitExpressionStance({ stance: 'doubt', opinion: '需要补充对照组' })).toBe(true)
    expect(canSubmitExpressionStance({ stance: 'adopt', opinion: '稳'.repeat(256) })).toBe(true)
    expect(canSubmitExpressionStance({ stance: 'adopt', opinion: '稳'.repeat(257) })).toBe(false)
    expect(canSubmitExpressionStance({
      stance: 'doubt',
      opinion: '',
      previous: { stance: 'doubt', opinion: '' },
    })).toBe(false)
  })

  test('blocks withdrawing stance while current user cites the target expression and allows it otherwise', () => {
    const citingNode = {
      uuid: 'node-2',
      graphUuid: 'graph-1',
      number: 2,
      authorUuid: 'me',
      markdown: '基于它的补充实验',
      expressionMarkdown: '我的后续表达',
      citations: [{ sourceUuid: 'node-1', sourceVersion: 1, sourceExpressionVersionUuid: 'ev-1', stance: 'adopt', snapshot: '原文', createdAt: '2026-12-08T07:05:00+08:00' }],
      images: [],
      conversation: [],
      createdAt: '2026-12-08T07:05:00+08:00',
    }
    const bareCitingNode = { ...citingNode, uuid: 'node-3', expressionMarkdown: '' }
    const otherUserNode = { ...citingNode, uuid: 'node-4', authorUuid: 'other' }

    expect(hasUserExpressionCitation([citingNode], 'node-1', 'me')).toBe(true)
    expect(hasUserExpressionCitation([bareCitingNode, otherUserNode], 'node-1', 'me')).toBe(false)
    expect(hasUserExpressionCitation([citingNode], 'node-1', undefined)).toBe(false)

    const client = new QueryClient()
    client.setQueryData(expressionStanceKeys.list('node-1'), {
      counts: { adopt: 1, doubt: 0, reject: 0 },
      items: [
        {
          uuid: 'stance-1',
          nodeUuid: 'node-1',
          userUuid: 'me',
          author: { uuid: 'me', name: '我', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
          stance: 'adopt',
          opinion: '我已引用验证',
          createdAt: '2026-12-08T07:00:00+08:00',
          updatedAt: '2026-12-08T07:00:00+08:00',
        },
      ],
    })

    const citedHtml = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        TooltipProvider,
        null,
        createElement(ExpressionStanceSection, { nodeUuid: 'node-1', viewer: { uuid: 'me' }, actions: [citingNode] }),
      ),
    ))
    expect(citedHtml).toContain('已被你的表达引用，不可撤回')
    expect(citedHtml).not.toContain('>撤回表态<')

    const uncitedHtml = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        TooltipProvider,
        null,
        createElement(ExpressionStanceSection, { nodeUuid: 'node-1', viewer: { uuid: 'me' }, actions: [bareCitingNode] }),
      ),
    ))
    expect(uncitedHtml).toContain('>撤回表态<')
    expect(uncitedHtml).not.toContain('已被你的表达引用，不可撤回')
  })
})
