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

/** 行动图右侧资料卡：依次展示图简介、参与者头像与底部轻量创建时间，避免与头图统计重复。 */
export function GraphDetailsAside({ description, descriptionMarkdown, createdAt, participantUuids, users }: GraphDetailsAsideProps) {
  const creationDate = new Date(createdAt)
  const creationDateLabel = Number.isNaN(creationDate.getTime()) ? createdAt : creationDateFormatter.format(creationDate)
  const remainingParticipantCount = Math.max(0, participantUuids.length - participantPreviewLimit)
  const hasBodySection = Boolean(description || participantUuids.length > 0)
  return (
    <aside className="min-w-0 grid gap-4 rounded-lg bg-soft p-4">
      {description && (
        <section>
          <h4 className="text-xs font-normal leading-5 text-muted">引文图简介</h4>
          <div className="mt-2">
            {descriptionMarkdown ? <MarkdownContent markdown={description} showImageCaptions={false} allowLinks={false} imageVariant="compact" /> : <p className="whitespace-pre-wrap text-sm leading-[1.75] text-copy">{getPlainMarkdownText(description)}</p>}
          </div>
        </section>
      )}
      {participantUuids.length > 0 && (
        <section>
          <h4 className="text-xs font-normal leading-5 text-muted">参与者</h4>
          <ul className="mt-2 flex flex-wrap gap-1">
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
            {remainingParticipantCount > 0 && <li className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-surface px-1 text-xs font-medium tabular-nums text-muted" title={`还有 ${remainingParticipantCount} 位参与者`}>
              +{remainingParticipantCount}
            </li>}
          </ul>
        </section>
      )}
      <p className={`text-xs leading-5 text-muted${hasBodySection ? ' border-t border-line pt-3' : ''}`}>
        创建于 <time dateTime={createdAt} title={formatFullPublicationTime(createdAt)}>{creationDateLabel}</time>
      </p>
    </aside>
  )
}
