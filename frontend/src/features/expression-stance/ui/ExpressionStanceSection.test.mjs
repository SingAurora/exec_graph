import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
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
})
