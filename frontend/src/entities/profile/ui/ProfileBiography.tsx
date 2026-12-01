import { EMPTY_BIO_DISPLAY } from '../model/defaults'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { getMarkdownSummary, getPlainMarkdownText } from '../../../shared/lib/markdownSummary'
import './profile-biography.css'

/** Renders a complete biography or sidebar preview, retaining images but never navigable text links. */
export function ProfileBiography({ biography, markdown = false, compact = false }: { biography: string; markdown?: boolean; compact?: boolean }) {
  if (!biography.trim()) {
    return <p className={'profile-biography profile-biography-placeholder' + (compact ? ' profile-biography-compact' : '')}>{EMPTY_BIO_DISPLAY}</p>
  }
  if (!markdown) {
    return <div className={'profile-biography' + (compact ? ' profile-biography-compact' : '')}>
      <p className={compact ? 'whitespace-pre-wrap text-[13px] leading-[1.5] text-muted' : 'whitespace-pre-wrap text-sm leading-[1.75] text-copy'}>{compact ? getMarkdownSummary(biography) : getPlainMarkdownText(biography)}</p>
    </div>
  }
  return (
    <div className={'profile-biography' + (compact ? ' profile-biography-compact' : '')}>
      <MarkdownContent markdown={biography} showImageCaptions={false} allowLinks={false} imageVariant={compact ? 'compact' : 'profile'} />
    </div>
  )
}
