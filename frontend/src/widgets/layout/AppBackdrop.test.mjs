import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AppBackdrop } from './AppBackdrop.tsx'

describe('AppBackdrop', () => {
  test('renders geometric action trail and connected nodes using theme variables without aria attributes', () => {
    const html = renderToStaticMarkup(createElement(AppBackdrop))

    expect(html).toContain('app-backdrop')
    expect(html).toContain('app-backdrop-trail')
    expect(html).toContain('<svg')
    expect(html).toContain('var(--app-doodle-ink)')
    expect(html).toContain('var(--app-doodle-fill)')
    expect(html).toContain('stroke-dasharray')
    expect(html).not.toContain('Illustrations/groovy')
    expect(html).not.toContain('aria-')
    expect(html).not.toContain('role=')
    expect(html).not.toContain('focusable=')
  })
})
