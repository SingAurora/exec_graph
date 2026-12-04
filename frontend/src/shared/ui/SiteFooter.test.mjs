import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SiteFooter } from './SiteFooter.tsx'

describe('SiteFooter', () => {
  test('renders both ICP and public security filing links without aria attributes', () => {
    const html = renderToStaticMarkup(createElement(SiteFooter, { className: 'mt-4' }))

    expect(html).toContain('闽ICP备2026045101号')
    expect(html).toContain('href="https://beian.miit.gov.cn/"')
    expect(html).toContain('闽公网安备 35020602000000号')
    expect(html).toContain('href="https://beian.mps.gov.cn/#/query/webSearch?code=35020602000000"')
    expect(html).toContain('whitespace-nowrap')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noreferrer"')
    expect(html).toContain('mt-4')
    expect(html).not.toContain('aria-')
    expect(html).not.toContain('role=')
  })
})
