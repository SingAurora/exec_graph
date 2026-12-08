/** 行动 Markdown 编辑器视图模式。 */
export type ActionEditorView = 'edit' | 'split' | 'preview'

/** 工具栏支持的轻量 Markdown 格式操作。 */
export type MarkdownFormatAction = 'heading' | 'bold' | 'list' | 'quote' | 'code'

/** 行动创建与修改共用的云端草稿数据结构。 */
export type ActionComposerDraft = {
  markdown: string
}

/** 校验恢复的行动草稿结构。 */
export function isActionComposerDraft(value: unknown): value is ActionComposerDraft {
  return Boolean(value && typeof value === 'object' && typeof (value as ActionComposerDraft).markdown === 'string')
}

export type MarkdownFormatResult = {
  nextValue: string
  selectionStart: number
  selectionEnd: number
}

function prefixLines(value: string, start: number, end: number, prefix: string, placeholder: string): MarkdownFormatResult {
  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1
  const nextNewline = value.indexOf('\n', end)
  const lineEnd = nextNewline === -1 ? value.length : nextNewline
  const block = value.slice(lineStart, lineEnd)

  if (!block && start === end) {
    const inserted = `${prefix}${placeholder}`
    return {
      nextValue: value.slice(0, lineStart) + inserted + value.slice(lineEnd),
      selectionStart: lineStart + prefix.length,
      selectionEnd: lineStart + inserted.length,
    }
  }

  const lines = block.split('\n')
  const formatted = lines.map((line) => (line.startsWith(prefix) ? line : `${prefix}${line}`)).join('\n')
  return {
    nextValue: value.slice(0, lineStart) + formatted + value.slice(lineEnd),
    selectionStart: lineStart,
    selectionEnd: lineStart + formatted.length,
  }
}

/** 按光标或选区插入常用 Markdown 语法，并返回更新后的正文与选区范围。 */
export function applyMarkdownFormat(
  value: string,
  rawStart: number,
  rawEnd: number,
  action: MarkdownFormatAction,
): MarkdownFormatResult {
  const start = Math.max(0, Math.min(rawStart, value.length))
  const end = Math.max(start, Math.min(rawEnd, value.length))
  const selected = value.slice(start, end)

  if (action === 'heading') return prefixLines(value, start, end, '## ', '标题')
  if (action === 'list') return prefixLines(value, start, end, '- ', '列表项')
  if (action === 'quote') return prefixLines(value, start, end, '> ', '引用内容')

  if (action === 'bold') {
    const inner = selected || '加粗文本'
    const inserted = `**${inner}**`
    return {
      nextValue: value.slice(0, start) + inserted + value.slice(end),
      selectionStart: start + 2,
      selectionEnd: start + 2 + inner.length,
    }
  }

  if (selected && !selected.includes('\n')) {
    const inserted = `\`${selected}\``
    return {
      nextValue: value.slice(0, start) + inserted + value.slice(end),
      selectionStart: start + 1,
      selectionEnd: start + 1 + selected.length,
    }
  }

  const body = selected || '代码内容'
  const leadingBreak = start > 0 && value[start - 1] !== '\n' ? '\n' : ''
  const trailingBreak = end < value.length && value[end] !== '\n' ? '\n' : ''
  const fenceStart = '```\n'
  const fenceEnd = '\n```'
  const inserted = `${leadingBreak}${fenceStart}${body}${fenceEnd}${trailingBreak}`
  const bodyStart = start + leadingBreak.length + fenceStart.length
  return {
    nextValue: value.slice(0, start) + inserted + value.slice(end),
    selectionStart: bodyStart,
    selectionEnd: bodyStart + body.length,
  }
}
