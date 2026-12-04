import { EMPTY_BIO_DISPLAY } from '../model/defaults'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { getMarkdownSummary, getPlainMarkdownText } from '../../../shared/lib/markdownSummary'
import './profile-biography.css'

/** Renders a complete biography or sidebar preview, retaining images but never navigable text links. */
export function ProfileBiography({ biography, markdown = false, compact = false, summary = false }: { biography: string; markdown?: boolean; compact?: boolean; summary?: boolean }) {
  if (!biography.trim()) {
    return (
      <p className={'profile-biography profile-biography-placeholder' + (compact ? ' profile-biography-compact' : '')}>{EMPTY_BIO_DISPLAY}</p>
    )
  }
  // 列表概览强制纯文本；资料卡和完整简介按 Markdown 开关决定。
  if (summary || !markdown) {
    const textClass = compact && summary
      ? 'line-clamp-2 text-xs leading-[1.55] text-muted'
      : compact
        ? 'whitespace-pre-wrap text-[13px] leading-[1.5] text-muted'
        : 'whitespace-pre-wrap text-sm leading-[1.75] text-copy'
    return (
      <div className={'profile-biography' + (compact ? ' profile-biography-compact' : '')}>
        <p className={textClass}>{compact ? getMarkdownSummary(biography) : getPlainMarkdownText(biography)}</p>
      </div>
    )
  }
  return (
    <div className={'profile-biography' + (compact ? ' profile-biography-compact' : '')}>
      <MarkdownContent markdown={biography} showImageCaptions={false} allowLinks={false} allowImagePreview={!compact} imageVariant={compact ? 'compact' : 'profile'} />
    </div>
  )
}
