import { ACTION_IMAGE_NOTE_LIMIT } from '../model/limits'
import type { PostImage } from '../../../shared/model/content'
import { clampSelection, insertBlock, type MarkdownFormatResult } from './action-markdown-format'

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

const markdownAssetImagePattern = /!\[[^[\]\r\n]*\]\(asset:([0-9a-fA-F-]{36})\)/g
const uploadingPlaceholderPattern = /!\[[^[\]\r\n]*\]\(uploading:([a-zA-Z0-9_-]+)\)/g
const genericImageNames = new Set(['image', 'img', 'photo', 'picture', 'screenshot', 'paste', 'pasted', 'action-image'])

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
  if (!base || genericImageNames.has(base.toLowerCase())) return '配图'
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
  if (entries.length === 0) return { nextValue: value, selectionStart: start, selectionEnd: end }
  const snippets = entries.map((entry) => `![${entry.alt.replace(/[\r\n[\]]/g, ' ').trim() || '配图'}](asset:${entry.assetUuid})`)
  const body = snippets.join('\n\n')
  const result = insertBlock(value, start, end, body, body.length, 0)
  return { nextValue: result.nextValue, selectionStart: result.selectionStart, selectionEnd: result.selectionStart }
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
  if (entries.length === 0) return { nextValue: value, selectionStart: start, selectionEnd: end }
  const body = entries.map((entry) => formatUploadingImagePlaceholder(entry.alt, entry.token)).join('\n\n')
  const result = insertBlock(value, start, end, body, body.length, 0)
  return { nextValue: result.nextValue, selectionStart: result.selectionStart, selectionEnd: result.selectionStart }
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
  if (!range) return { found: false, nextValue: value, selectionStart: cursorStart, selectionEnd: cursorEnd }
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
  if (!range) return { found: false, nextValue: value, selectionStart: cursorStart, selectionEnd: cursorEnd }
  let [removeStart, removeEnd] = range
  const hasDoubleBefore = removeStart >= 2 && value.slice(removeStart - 2, removeStart) === '\n\n'
  const hasDoubleAfter = value.slice(removeEnd, removeEnd + 2) === '\n\n'
  const hasNewlineBefore = removeStart >= 1 && value[removeStart - 1] === '\n'
  const hasNewlineAfter = value[removeEnd] === '\n'
  if (hasDoubleBefore && hasDoubleAfter) removeStart -= 2
  else if (hasNewlineBefore && hasNewlineAfter) removeStart -= 1
  else if (removeStart === 0 && hasDoubleAfter) removeEnd += 2
  else if (removeStart === 0 && hasNewlineAfter) removeEnd += 1
  else if (removeEnd === value.length && hasDoubleBefore) removeStart -= 2
  else if (removeEnd === value.length && hasNewlineBefore) removeStart -= 1
  const nextValue = value.slice(0, removeStart) + value.slice(removeEnd)
  return {
    found: true,
    nextValue,
    selectionStart: adjustCursorAfterRangeEdit(cursorStart, removeStart, removeEnd, 0),
    selectionEnd: adjustCursorAfterRangeEdit(cursorEnd, removeStart, removeEnd, 0),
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
    if (image.assetUuid) byAsset.set(image.assetUuid.toLowerCase(), image)
  }
  return referenced.map((assetUuid) => byAsset.get(assetUuid) ?? {
    assetUuid,
    url: `/api/commands/media/file?assetUuid=${encodeURIComponent(assetUuid)}`,
    alt: '配图',
  })
}
