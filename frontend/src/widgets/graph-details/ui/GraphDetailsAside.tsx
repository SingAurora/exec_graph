import type { UserProfile } from '../../../entities/profile/model/types'
import { formatFullPublicationTime } from '../../../shared/lib/date'
import { Avatar } from '../../../shared/ui/Avatar'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { getPlainMarkdownText } from '../../../shared/lib/markdownSummary'

type GraphDetailsAsideProps = {
  description: string
  descriptionMarkdown: boolean
  createdAt: string
  participantUuids: string[]
  users: UserProfile[]
}

const creationDateFormatter = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: 'numeric', day: 'numeric' })
const participantPreviewLimit = 5

/** 引文图左侧边栏资料卡：依次展示引文图简介、参与者头像与底部轻量创建时间，适配 224px 侧栏。 */
export function GraphDetailsAside({ description, descriptionMarkdown, createdAt, participantUuids, users }: GraphDetailsAsideProps) {
  const creationDate = new Date(createdAt)
  const creationDateLabel = Number.isNaN(creationDate.getTime()) ? createdAt : creationDateFormatter.format(creationDate)
  const remainingParticipantCount = Math.max(0, participantUuids.length - participantPreviewLimit)
  const hasBodySection = Boolean(description || participantUuids.length > 0)
  return (
    <aside className="min-w-0 grid gap-3.5 rounded-xl border border-line/80 bg-surface p-3.5">
      {description && (
        <section className="min-w-0">
          <h4 className="text-xs font-medium leading-5 text-muted">引文图简介</h4>
          <div className="mt-1.5 text-xs leading-[1.75] text-copy break-words">
            {descriptionMarkdown ? <MarkdownContent markdown={description} showImageCaptions={false} allowLinks={false} imageVariant="compact" /> : <p className="whitespace-pre-wrap text-xs leading-[1.75] text-copy">{getPlainMarkdownText(description)}</p>}
          </div>
        </section>
      )}
      {participantUuids.length > 0 && (
        <section className="min-w-0">
          <h4 className="text-xs font-medium leading-5 text-muted">参与者</h4>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {participantUuids.slice(0, participantPreviewLimit).map((id) => {
              const profile = users.find((user) => user.uuid === id)
              const name = profile?.name || id
              return (
                <li key={id} className="flex">
                  <ProfilePreview profile={profile} userUuid={id} className="inline-flex rounded-lg transition hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal">
                    <Avatar profile={profile} label={name} size="compact" />
                  </ProfilePreview>
                </li>
              )
            })}
            {remainingParticipantCount > 0 && <li className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-soft px-1 text-xs font-medium tabular-nums text-muted" title={`还有 ${remainingParticipantCount} 位参与者`}>
              +{remainingParticipantCount}
            </li>}
          </ul>
        </section>
      )}
      <p className={`text-[11px] leading-5 text-muted${hasBodySection ? ' border-t border-line/70 pt-2.5' : ''}`}>
        创建于 <time dateTime={createdAt} title={formatFullPublicationTime(createdAt)}>{creationDateLabel}</time>
      </p>
    </aside>
  )
}
