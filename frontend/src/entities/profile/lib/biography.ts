import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'

/** 判断资料卡中是否存在可展示的简介内容（Markdown 模式保留图片与富文本，纯文本模式忽略仅含图片标记的内容）。 */
export function hasCompactBiography(biography: string, markdown = false): boolean {
  return markdown ? Boolean(biography.trim()) : Boolean(getMarkdownSummary(biography))
}
