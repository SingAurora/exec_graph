import type { UserProfile } from '../../../entities/profile/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { Avatar } from '../../../shared/ui/Avatar'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { getPlainMarkdownText } from '../../../shared/lib/markdownSummary'

type GraphDetailsAsideProps = {
  description: string
  descriptionMarkdown: boolean
  createdAt: string
  actionCount: number
  lastActionAt?: string
  participantUuids: string[]
  users: UserProfile[]
}

const creationDateFormatter = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: 'numeric', day: 'numeric' })
const participantPreviewLimit = 5

/** Graph introduction, recent activity and participant profile links beside the lists. */
export function GraphDetailsAside({ description, descriptionMarkdown, createdAt, actionCount, lastActionAt, participantUuids, users }: GraphDetailsAsideProps) {
  const creationDate = new Date(createdAt)
  const creationDateLabel = Number.isNaN(creationDate.getTime()) ? createdAt : creationDateFormatter.format(creationDate)
  const remainingParticipantCount = Math.max(0, participantUuids.length - participantPreviewLimit)
  return (
    <aside className="min-w-0 rounded-lg bg-soft p-4">
      <dl className="grid gap-3 text-[13px] leading-5">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-muted">创建时间</dt>
          <dd className="text-right text-copy"><time dateTime={createdAt} title={formatFullPublicationTime(createdAt)}>{creationDateLabel}</time></dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-muted">累计行动</dt>
          <dd className="text-right tabular-nums text-ink">{actionCount} 条</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-muted">最近行动</dt>
          <dd className="text-right text-copy">{lastActionAt
            ? <time dateTime={lastActionAt} title={formatFullPublicationTime(lastActionAt)}>{formatPublicationTime(lastActionAt)}</time>
            : '暂无'}</dd>
        </div>
      </dl>
      {participantUuids.length > 0 && <section className="mt-5">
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
      </section>}
      {description && <section className="mt-5 pt-4">
        <h4 className="text-xs font-normal leading-5 text-muted">图简介</h4>
        <div className="mt-2">
          {descriptionMarkdown ? <MarkdownContent markdown={description} showImageCaptions={false} allowLinks={false} imageVariant="compact" /> : <p className="whitespace-pre-wrap text-sm leading-[1.75] text-copy">{getPlainMarkdownText(description)}</p>}
        </div>
      </section>}
    </aside>
  )
}
