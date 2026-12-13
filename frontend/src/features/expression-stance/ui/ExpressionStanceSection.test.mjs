import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import { expressionStanceKeys } from '../api/stances.ts'
import {
  applyStancePrefill,
  canSubmitExpressionStance,
  EXPRESSION_STANCE_OPINION_LIMIT,
  findUserExpressionStance,
} from '../model/rules.ts'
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
    expect(html).toContain('登录后可对这条观点发表认可、质疑或反对表态')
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
    expect(html).toContain('placeholder="写明你的理由（必填）"')
    expect(html).not.toContain('认可可直接发表')
    expect(html).toMatch(/<button class="primary-button" type="submit" disabled="">发表表态<\/button>/)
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
    expect(html).not.toContain('登录后可对这条观点发表')
  })

  test('canSubmitExpressionStance requires non-empty opinion for adopt/doubt/reject and enforces 256-rune limit', () => {
    expect(EXPRESSION_STANCE_OPINION_LIMIT).toBe(256)
    expect(canSubmitExpressionStance({ stance: 'adopt', opinion: '   ' })).toBe(false)
    expect(canSubmitExpressionStance({ stance: 'doubt', opinion: '   ' })).toBe(false)
    expect(canSubmitExpressionStance({ stance: 'reject', opinion: '' })).toBe(false)
    expect(canSubmitExpressionStance({ stance: 'doubt', opinion: '需要补充对照组' })).toBe(true)
    expect(canSubmitExpressionStance({ stance: 'adopt', opinion: '稳'.repeat(256) })).toBe(true)
    expect(canSubmitExpressionStance({ stance: 'adopt', opinion: '稳'.repeat(257) })).toBe(false)
    expect(canSubmitExpressionStance({
      stance: 'doubt',
      opinion: '原理由',
      previous: { stance: 'doubt', opinion: '原理由' },
    })).toBe(false)
  })

  test('allows withdrawing stance independently and pre-fills citation drafts without overwriting edits', () => {
    const stanceList = {
      counts: { adopt: 1, doubt: 1, reject: 0 },
      items: [
        {
          uuid: 'stance-other',
          nodeUuid: 'node-1',
          userUuid: 'other',
          author: { uuid: 'other', name: '林深', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
          stance: 'adopt',
          opinion: '别人的看法',
          createdAt: '2026-12-08T07:00:00+08:00',
          updatedAt: '2026-12-08T07:00:00+08:00',
        },
        {
          uuid: 'stance-me',
          nodeUuid: 'node-1',
          userUuid: 'me',
          author: { uuid: 'me', name: '我', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
          stance: 'doubt',
          opinion: '对照组火候不同',
          createdAt: '2026-12-08T07:05:00+08:00',
          updatedAt: '2026-12-08T07:05:00+08:00',
        },
      ],
    }

    const client = new QueryClient()
    client.setQueryData(expressionStanceKeys.list('node-1'), stanceList)
    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        TooltipProvider,
        null,
        createElement(ExpressionStanceSection, { nodeUuid: 'node-1', viewer: { uuid: 'me' } }),
      ),
    ))
    expect(html).toContain('>撤回表态<')

    const prefill = findUserExpressionStance(stanceList, 'me')
    expect(prefill).toEqual({ stance: 'doubt', opinion: '对照组火候不同' })
    expect(findUserExpressionStance(stanceList, 'guest')).toBeUndefined()

    const untouchedDraft = [{ sourceUuid: 'node-1', stance: 'adopt', opinion: '', touched: false }]
    expect(applyStancePrefill(untouchedDraft, 'node-1', prefill)).toEqual([
      { sourceUuid: 'node-1', stance: 'doubt', opinion: '对照组火候不同', touched: false },
    ])

    const editedDraft = [{ sourceUuid: 'node-1', stance: 'reject', opinion: '我改了理由', touched: true }]
    expect(applyStancePrefill(editedDraft, 'node-1', prefill)).toEqual(editedDraft)
    expect(applyStancePrefill([], 'node-1', prefill)).toEqual([])
  })
})
