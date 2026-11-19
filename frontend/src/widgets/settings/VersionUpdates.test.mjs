import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { VersionUpdates } from './VersionUpdates.tsx'
import { currentVersion, versionUpdates } from './version-updates.ts'

describe('version updates', () => {
  test('shows the latest version first and marks it as latest', () => {
    const html = renderToStaticMarkup(createElement(VersionUpdates))
    expect(html).toContain(currentVersion.version)
    expect(html).toContain('最新')
    expect(html).toContain(currentVersion.title)
    for (const update of versionUpdates) expect(html).toContain(update.version)
  })
})
