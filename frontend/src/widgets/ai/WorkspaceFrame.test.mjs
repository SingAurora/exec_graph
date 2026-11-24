import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { WorkspaceFrame } from './WorkspaceFrame.tsx'
import { resizeChatInput } from './model/chat-input.ts'
import { ACTION_CONTENT_LIMIT } from '../../entities/action/model/limits.ts'

const noop = () => {}
const render = (action) => renderToStaticMarkup(createElement(WorkspaceFrame, {
  title: '记录第一次行动', help: null, messages: [], profileName: '乔',
  input: '', placeholder: '说说这次实际做了什么', sending: false,
  onInputChange: noop, onSend: noop, onBack: noop,
  action, expression: { markdown: '', empty: '暂无表达' }, agreement: null, footer: null,
}))

describe('workspace document preview', () => {
  test('does not show the internal action title above its Markdown', () => {
    const html = render({ title: '解放波士顿', markdown: '先攻下小城。', empty: '在 AI 对话中描述这次行动' })
    expect(html).not.toContain('解放波士顿')
    expect(html).not.toContain('标题 5/30')
    expect(html).toContain(`正文 6/${ACTION_CONTENT_LIMIT}`)
  })

  test('keeps the Markdown heading as the only visible title', () => {
    const html = render({ title: '解放波士顿', markdown: '# 解放波士顿\n\n先攻下小城。', empty: '' })
    expect(html.match(/解放波士顿/g)).toHaveLength(1)
  })

  test('limits the chat input to 1000 characters and shows the counter', () => {
    const html = render({ markdown: '', empty: '' })
    expect(html).toMatch(/maxlength="1000"/i)
    expect(html).toContain('0/1000')
    expect(html).toContain('workspace-chat-input')
    expect(html).not.toContain('标题 0/30')
    expect(html).toContain(`正文 0/${ACTION_CONTENT_LIMIT}`)
  })

  test('grows the chat input up to 128px and then keeps a scrollable height', () => {
    const long = { scrollHeight: 200, style: { height: '' } }
    resizeChatInput(long)
    expect(long.style.height).toBe('128px')

    const short = { scrollHeight: 60, style: { height: '' } }
    resizeChatInput(short)
    expect(short.style.height).toBe('60px')
  })
})
