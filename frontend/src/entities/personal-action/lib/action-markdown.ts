import { ACTION_IMAGE_NOTE_LIMIT } from '../model/limits'
import type { PostImage } from '../../../shared/model/content'

/** 行动 Markdown 编辑器视图模式。 */
export type ActionEditorView = 'edit' | 'split' | 'preview'

/** 工具栏支持的轻量 Markdown 格式操作。 */
export type MarkdownFormatAction =
  | 'heading'
  | 'bold'
  | 'italic'
  | 'strikethrough'
  | 'list'
  | 'ordered-list'
  | 'task-list'
  | 'quote'
  | 'inline-code'
  | 'code-block'
  | 'link'
  | 'table'
  | 'divider'

/** 个人行动云端草稿协议版本；破坏性字段变更时递增此版本号以自动清理旧草稿。 */
export const ACTION_DRAFT_SCHEMA_VERSION = 1

/** 行动创建与修改共用的云端草稿数据结构（images 仅保存本次新上传的草稿图片）。 */
export type ActionComposerDraft = {
  schemaVersion?: number
  title?: string
  markdown: string
  images?: PostImage[]
}

function isPostImageItem(value: unknown): value is PostImage {
  if (!value || typeof value !== 'object') return false
  const candidate = value as PostImage
  return (
    typeof candidate.assetUuid === 'string' &&
    candidate.assetUuid.length > 0 &&
    typeof candidate.url === 'string' &&
    typeof candidate.alt === 'string'
  )
}

/** 校验恢复的行动草稿结构；传入 expectedSchemaVersion 时严格校验协议版本。 */
export function isActionComposerDraft(value: unknown, expectedSchemaVersion?: number): value is ActionComposerDraft {
  if (!value || typeof value !== 'object') return false
  const candidate = value as ActionComposerDraft
  if (expectedSchemaVersion !== undefined && candidate.schemaVersion !== expectedSchemaVersion) return false
  if (candidate.title !== undefined && typeof candidate.title !== 'string') return false
  if (typeof candidate.markdown !== 'string') return false
  if (candidate.images === undefined) return true
  return Array.isArray(candidate.images) && candidate.images.every(isPostImageItem)
}

export type MarkdownFormatResult = {
  nextValue: string
  selectionStart: number
  selectionEnd: number
}

const markdownAssetImagePattern = /!\[[^[\]\r\n]*\]\(asset:([0-9a-fA-F-]{36})\)/g
const uploadingPlaceholderPattern = /!\[[^[\]\r\n]*\]\(uploading:([a-zA-Z0-9_-]+)\)/g
const genericImageNames = new Set(['image', 'img', 'photo', 'picture', 'screenshot', 'paste', 'pasted', 'action-image'])

function isHttpUrl(value: string): boolean {
  return /^https?:\/\/\S+$/i.test(value)
}

function clampSelection(value: string, rawStart: number, rawEnd: number): [number, number] {
  const start = Math.max(0, Math.min(rawStart, value.length))
  const end = Math.max(start, Math.min(rawEnd, value.length))
  return [start, end]
}

function wrapInline(
  value: string,
  start: number,
  end: number,
  marker: string,
  placeholder: string,
): MarkdownFormatResult {
  const inner = value.slice(start, end) || placeholder
  const inserted = `${marker}${inner}${marker}`
  return {
    nextValue: value.slice(0, start) + inserted + value.slice(end),
    selectionStart: start + marker.length,
    selectionEnd: start + marker.length + inner.length,
  }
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

function prefixOrderedLines(value: string, start: number, end: number): MarkdownFormatResult {
  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1
  const nextNewline = value.indexOf('\n', end)
  const lineEnd = nextNewline === -1 ? value.length : nextNewline
  const block = value.slice(lineStart, lineEnd)

  if (!block && start === end) {
    const prefix = '1. '
    const inserted = `${prefix}列表项`
    return {
      nextValue: value.slice(0, lineStart) + inserted + value.slice(lineEnd),
      selectionStart: lineStart + prefix.length,
      selectionEnd: lineStart + inserted.length,
    }
  }

  let order = 1
  const formatted = block
    .split('\n')
    .map((line) => (/^\d+\.\s/.test(line) ? line : `${order++}. ${line}`))
    .join('\n')
  return {
    nextValue: value.slice(0, lineStart) + formatted + value.slice(lineEnd),
    selectionStart: lineStart,
    selectionEnd: lineStart + formatted.length,
  }
}

function insertBlock(
  value: string,
  start: number,
  end: number,
  body: string,
  selectOffsetStart: number,
  selectLength: number,
  doubleLeading = false,
): MarkdownFormatResult {
  let leadingBreak = ''
  if (start > 0) {
    if (doubleLeading) {
      leadingBreak = value[start - 1] === '\n'
        ? (start >= 2 && value[start - 2] === '\n' ? '' : '\n')
        : '\n\n'
    } else if (value[start - 1] !== '\n') {
      leadingBreak = '\n'
    }
  }
  const trailingBreak = end < value.length && value[end] !== '\n' ? '\n' : ''
  const inserted = `${leadingBreak}${body}${trailingBreak}`
  const anchor = start + leadingBreak.length + selectOffsetStart
  return {
    nextValue: value.slice(0, start) + inserted + value.slice(end),
    selectionStart: anchor,
    selectionEnd: anchor + selectLength,
  }
}

/** 按光标或选区插入常用 Markdown 语法，并返回更新后的正文与选区范围。 */
export function applyMarkdownFormat(
  value: string,
  rawStart: number,
  rawEnd: number,
  action: MarkdownFormatAction,
): MarkdownFormatResult {
  const [start, end] = clampSelection(value, rawStart, rawEnd)
  const selected = value.slice(start, end)

  switch (action) {
    case 'heading':
      return prefixLines(value, start, end, '## ', '标题')
    case 'list':
      return prefixLines(value, start, end, '- ', '列表项')
    case 'task-list':
      return prefixLines(value, start, end, '- [ ] ', '待办事项')
    case 'quote':
      return prefixLines(value, start, end, '> ', '引用内容')
    case 'ordered-list':
      return prefixOrderedLines(value, start, end)
    case 'bold':
      return wrapInline(value, start, end, '**', '加粗文本')
    case 'italic':
      return wrapInline(value, start, end, '*', '斜体文本')
    case 'strikethrough':
      return wrapInline(value, start, end, '~~', '删除文本')
    case 'inline-code':
      return wrapInline(value, start, end, '`', '代码')
    case 'code-block': {
      const body = selected || '代码内容'
      const fenceStart = '```\n'
      return insertBlock(value, start, end, `${fenceStart}${body}\n\`\`\``, fenceStart.length, body.length)
    }
    case 'link': {
      if (selected && isHttpUrl(selected)) {
        const label = '链接说明'
        const inserted = `[${label}](${selected})`
        return {
          nextValue: value.slice(0, start) + inserted + value.slice(end),
          selectionStart: start + 1,
          selectionEnd: start + 1 + label.length,
        }
      }
      if (selected) {
        const prefix = `[${selected}](`
        const urlPlaceholder = 'https://'
        const inserted = `${prefix}${urlPlaceholder})`
        return {
          nextValue: value.slice(0, start) + inserted + value.slice(end),
          selectionStart: start + prefix.length,
          selectionEnd: start + prefix.length + urlPlaceholder.length,
        }
      }
      const label = '链接文本'
      const inserted = `[${label}](https://)`
      return {
        nextValue: value.slice(0, start) + inserted + value.slice(end),
        selectionStart: start + 1,
        selectionEnd: start + 1 + label.length,
      }
    }
    case 'table': {
      const template = '| 列 1 | 列 2 |\n| --- | --- |\n| 内容 1 | 内容 2 |'
      const firstHeader = '列 1'
      return insertBlock(value, start, end, template, template.indexOf(firstHeader), firstHeader.length)
    }
    case 'divider': {
      const result = insertBlock(value, start, end, '---\n', 4, 0, true)
      if (end < value.length && value[end] === '\n') {
        const leadingBreak = result.nextValue.slice(0, result.selectionStart - 4).slice(start)
        const inserted = `${leadingBreak}---`
        return {
          nextValue: value.slice(0, start) + inserted + value.slice(end),
          selectionStart: start + inserted.length,
          selectionEnd: start + inserted.length,
        }
      }
      return result
    }
  }
}

/** 选中单行非链接文本并直接粘贴 HTTP(S) 链接时，自动转为 `[选中文本](链接)`。 */
export function applyMarkdownUrlPaste(
  value: string,
  rawStart: number,
  rawEnd: number,
  pastedText: string,
): MarkdownFormatResult | null {
  const [start, end] = clampSelection(value, rawStart, rawEnd)
  if (start === end) return null
  const selected = value.slice(start, end)
  if (selected.includes('\n') || selected.trim().length === 0 || isHttpUrl(selected.trim())) {
    return null
  }
  const url = pastedText.trim()
  if (!isHttpUrl(url)) return null
  const inserted = `[${selected}](${url})`
  return {
    nextValue: value.slice(0, start) + inserted + value.slice(end),
    selectionStart: start + inserted.length,
    selectionEnd: start + inserted.length,
  }
}

/** 提取正文中按出现顺序排列且去重的站内图片 UUID（小写）。 */
export function extractReferencedAssetUuids(markdown: string): string[] {
  const result: string[] = []
  const seen = new Set<string>()
  for (const match of markdown.matchAll(markdownAssetImagePattern)) {
    const assetUuid = match[1].toLowerCase()
    if (seen.has(assetUuid)) continue
    seen.add(assetUuid)
    result.push(assetUuid)
  }
  return result
}

/** 将上传文件名规整为可读的 Markdown 图片说明，空白或泛化截图名回退为「配图」。 */
export function defaultActionImageAlt(fileName?: string): string {
  const base = (fileName ?? '')
    .replace(/\.[^.]+$/, '')
    .replace(/[\r\n[\]]/g, ' ')
    .trim()
  if (!base || genericImageNames.has(base.toLowerCase())) {
    return '配图'
  }
  return [...base].slice(0, ACTION_IMAGE_NOTE_LIMIT).join('')
}

/** 在指定光标或选区插入一张或多张站内图片 Markdown 语法，光标落到末尾。 */
export function insertMarkdownImages(
  value: string,
  rawStart: number,
  rawEnd: number,
  entries: { alt: string; assetUuid: string }[],
): MarkdownFormatResult {
  const [start, end] = clampSelection(value, rawStart, rawEnd)
  if (entries.length === 0) {
    return { nextValue: value, selectionStart: start, selectionEnd: end }
  }
  const snippets = entries.map((entry) => `![${entry.alt.replace(/[\r\n[\]]/g, ' ').trim() || '配图'}](asset:${entry.assetUuid})`)
  const body = snippets.join('\n\n')
  const result = insertBlock(value, start, end, body, body.length, 0)
  return {
    nextValue: result.nextValue,
    selectionStart: result.selectionStart,
    selectionEnd: result.selectionStart,
  }
}

/** 生成单张图片上传中的行内 Markdown 占位锚点。 */
export function formatUploadingImagePlaceholder(alt: string, token: string): string {
  const cleanAlt = alt.replace(/[\r\n[\]]/g, ' ').trim() || '配图'
  return `![上传中：${cleanAlt}…](uploading:${token})`
}

/** 统计正文中仍未完成的图片上传占位锚点数量。 */
export function countUploadingImagePlaceholders(markdown: string): number {
  return Array.from(markdown.matchAll(uploadingPlaceholderPattern)).length
}

/** 选图/粘贴/拖拽后立即在光标处插入上传占位锚点，让用户立刻看到反馈并可继续编辑正文。 */
export function insertUploadingImagePlaceholders(
  value: string,
  rawStart: number,
  rawEnd: number,
  entries: { alt: string; token: string }[],
): MarkdownFormatResult {
  const [start, end] = clampSelection(value, rawStart, rawEnd)
  if (entries.length === 0) {
    return { nextValue: value, selectionStart: start, selectionEnd: end }
  }
  const body = entries.map((entry) => formatUploadingImagePlaceholder(entry.alt, entry.token)).join('\n\n')
  const result = insertBlock(value, start, end, body, body.length, 0)
  return {
    nextValue: result.nextValue,
    selectionStart: result.selectionStart,
    selectionEnd: result.selectionStart,
  }
}

function adjustCursorAfterRangeEdit(pos: number, rangeStart: number, rangeEnd: number, replacementLength: number): number {
  if (pos <= rangeStart) return pos
  if (pos >= rangeEnd) return pos + (replacementLength - (rangeEnd - rangeStart))
  return rangeStart + replacementLength
}

function findUploadingTokenRange(value: string, token: string): [number, number] | null {
  for (const match of value.matchAll(uploadingPlaceholderPattern)) {
    if (match[1] !== token || match.index === undefined) continue
    return [match.index, match.index + match[0].length]
  }
  return null
}

/** 上传完成后将对应占位锚点原地替换为真实图片语法，并按差值平移用户当前光标，不干扰正在输入的文字。 */
export function replaceUploadingImagePlaceholder(
  value: string,
  token: string,
  entry: { alt: string; assetUuid: string },
  cursorStart: number,
  cursorEnd: number,
): MarkdownFormatResult & { found: boolean } {
  const range = findUploadingTokenRange(value, token)
  if (!range) {
    return { found: false, nextValue: value, selectionStart: cursorStart, selectionEnd: cursorEnd }
  }
  const [matchStart, matchEnd] = range
  const cleanAlt = entry.alt.replace(/[\r\n[\]]/g, ' ').trim() || '配图'
  const snippet = `![${cleanAlt}](asset:${entry.assetUuid})`
  const nextValue = value.slice(0, matchStart) + snippet + value.slice(matchEnd)
  return {
    found: true,
    nextValue,
    selectionStart: adjustCursorAfterRangeEdit(cursorStart, matchStart, matchEnd, snippet.length),
    selectionEnd: adjustCursorAfterRangeEdit(cursorEnd, matchStart, matchEnd, snippet.length),
  }
}

/** 上传失败时清理对应占位锚点及多余换行，并同步修正当前光标位置。 */
export function removeUploadingImagePlaceholder(
  value: string,
  token: string,
  cursorStart: number,
  cursorEnd: number,
): MarkdownFormatResult & { found: boolean } {
  const range = findUploadingTokenRange(value, token)
  if (!range) {
    return { found: false, nextValue: value, selectionStart: cursorStart, selectionEnd: cursorEnd }
  }
  let [removeStart, removeEnd] = range
  let replacement = ''
  const hasDoubleBefore = removeStart >= 2 && value.slice(removeStart - 2, removeStart) === '\n\n'
  const hasDoubleAfter = value.slice(removeEnd, removeEnd + 2) === '\n\n'
  const hasNewlineBefore = removeStart >= 1 && value[removeStart - 1] === '\n'
  const hasNewlineAfter = value[removeEnd] === '\n'
  if (hasDoubleBefore && hasDoubleAfter) {
    removeStart -= 2
  } else if (hasNewlineBefore && hasNewlineAfter) {
    removeStart -= 1
    replacement = ''
  } else if (removeStart === 0 && hasDoubleAfter) {
    removeEnd += 2
  } else if (removeStart === 0 && hasNewlineAfter) {
    removeEnd += 1
  } else if (removeEnd === value.length && hasDoubleBefore) {
    removeStart -= 2
  } else if (removeEnd === value.length && hasNewlineBefore) {
    removeStart -= 1
  }
  const nextValue = value.slice(0, removeStart) + replacement + value.slice(removeEnd)
  return {
    found: true,
    nextValue,
    selectionStart: adjustCursorAfterRangeEdit(cursorStart, removeStart, removeEnd, replacement.length),
    selectionEnd: adjustCursorAfterRangeEdit(cursorEnd, removeStart, removeEnd, replacement.length),
  }
}

/** 仅解析当前正文实际引用的站内图片列表，避免已被删除的旧附件再次出现在预览末尾。 */
export function resolveActionPreviewImages(
  markdown: string,
  initialImages: PostImage[],
  draftImages: PostImage[],
): PostImage[] {
  const referenced = extractReferencedAssetUuids(markdown)
  if (referenced.length === 0) return []
  const byAsset = new Map<string, PostImage>()
  for (const image of [...initialImages, ...draftImages]) {
    if (image.assetUuid) {
      byAsset.set(image.assetUuid.toLowerCase(), image)
    }
  }
  return referenced.map((assetUuid) => byAsset.get(assetUuid) ?? {
    assetUuid,
    url: `/api/commands/media/file?assetUuid=${encodeURIComponent(assetUuid)}`,
    alt: '配图',
  })
}
