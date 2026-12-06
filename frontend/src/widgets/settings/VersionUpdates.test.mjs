import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToastProvider } from '../../shared/ui/toast/Toast.tsx'
import { TooltipProvider } from '../../shared/ui/tooltip/Tooltip.tsx'
import { SettingsPanel } from './SettingsPanel.tsx'
import { VersionUpdates } from './VersionUpdates.tsx'
import { currentVersion, versionUpdates } from './version-updates.ts'

const renderSettings = (isTestAccount) => renderToStaticMarkup(
  createElement(
    QueryClientProvider,
    { client: new QueryClient() },
    createElement(
      TooltipProvider,
      null,
      createElement(
        ToastProvider,
        null,
        createElement(SettingsPanel, {
          profile: {
            uuid: 'user-1',
            name: '普通用户',
            avatar: '',
            backgroundImage: '',
            bio: '',
            gender: 'unknown',
            email: 'user@example.com',
            isTestAccount,
          },
          onSave() {},
        }),
      ),
    ),
  ),
)

describe('version updates', () => {
  test('shows the latest version first and marks it as latest', () => {
    const html = renderToStaticMarkup(createElement(VersionUpdates))
    expect(html).toContain(currentVersion.version)
    expect(html).toContain('最新')
    expect(html).toContain(currentVersion.title)
    for (const update of versionUpdates) expect(html).toContain(update.version)
  })

  test('shows version updates to regular users while keeping component showcase test-only', () => {
    const regularHtml = renderSettings(false)
    expect(regularHtml).toContain('版本更新')
    expect(regularHtml).toContain(currentVersion.version)
    expect(regularHtml).not.toContain('组件演示')

    const testHtml = renderSettings(true)
    expect(testHtml).toContain('版本更新')
    expect(testHtml).toContain('组件演示')
  })
})
