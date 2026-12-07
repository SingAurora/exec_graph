import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import { expressionStanceKeys } from '../api/stances.ts'
import { canSubmitExpressionStance, EXPRESSION_STANCE_OPINION_LIMIT } from '../model/rules.ts'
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

  test('renders 200-char capped textarea, allows opinion-free adopt submission, and collapses empty opinion paragraphs', () => {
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

    expect(html).toContain('maxLength="200"')
    expect(html).toContain('max-h-36')
    expect(html).toContain('resize-none')
    expect(html).toContain('0/200')
    expect(html).toContain('认可可直接发表，也可补充说明')
    expect(html).toMatch(/<button class="primary-button" type="submit">发表表态<\/button>/)
    expect(html).toContain('乔')
    expect(html).toContain('需要补做一组冷水下锅对照')
    expect(html.match(/mt-1\.5 whitespace-pre-wrap/g)?.length).toBe(1)
  })

  test('canSubmitExpressionStance enforces optional adopt vs required doubt/reject and 200-rune limit', () => {
    expect(EXPRESSION_STANCE_OPINION_LIMIT).toBe(200)
    expect(canSubmitExpressionStance({ stance: 'adopt', opinion: '   ' })).toBe(true)
    expect(canSubmitExpressionStance({ stance: 'doubt', opinion: '   ' })).toBe(false)
    expect(canSubmitExpressionStance({ stance: 'reject', opinion: '' })).toBe(false)
    expect(canSubmitExpressionStance({ stance: 'doubt', opinion: '需要补充对照组' })).toBe(true)
    expect(canSubmitExpressionStance({ stance: 'adopt', opinion: '稳'.repeat(200) })).toBe(true)
    expect(canSubmitExpressionStance({ stance: 'adopt', opinion: '稳'.repeat(201) })).toBe(false)
    expect(canSubmitExpressionStance({
      stance: 'adopt',
      opinion: '',
      previous: { stance: 'adopt', opinion: '' },
    })).toBe(false)
  })
})
