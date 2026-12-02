import { useMemo, type ReactNode } from 'react'
import { Link2 } from 'lucide-react'
import { useInfiniteList } from '../../../shared/lib/useInfiniteList'
import type { ActionReference } from '../../../entities/action/lib/references'
import { getActionExpression } from '../../../entities/action/lib/expressions'
import type { UserProfile } from '../../../entities/profile/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getNodeCode } from '../../../entities/action/lib/node-code'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { Avatar } from '../../../shared/ui/Avatar'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { EmptyState, ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'

type Props = {
  references: ActionReference[]
  users: UserProfile[]
  active: boolean
  infinite?: boolean
  searchQuery?: string
  showEnd?: boolean
  showNodeCodes?: boolean
  showTypeBadge?: boolean
  unreadTargetUuids?: Set<string>
  onExplore: (reference: ActionReference) => void
  renderContext?: (reference: ActionReference) => ReactNode
  renderTrailing?: (reference: ActionReference) => ReactNode
}

const stanceLabels = { adopt: '认可', doubt: '质疑', reject: '反对' } as const

/** 引用栏目展示“谁引用了谁的表达、态度和观点”。 */
export function CitationList({ references, users, active, infinite = true, searchQuery, showEnd, showNodeCodes = true, showTypeBadge = true, unreadTargetUuids, onExplore, renderContext, renderTrailing }: Props) {
  const citations = useMemo(() => references.filter((reference) => reference.isCitation), [references])
  const usersById = useMemo(() => new Map(users.map((user) => [user.uuid, user])), [users])
  const { visibleCount, endRef, hasMore } = useInfiniteList({ itemCount: citations.length, infinite, active })

  if (!citations.length) return searchQuery?.trim()
    ? <EmptyState compact title="没有找到匹配的引用" description="换个关键词试试" />
    : <ListEmptyState />

  return (
    <div className="min-w-0">
      {(infinite ? citations.slice(0, visibleCount) : citations).map((reference) => {
        const sourceAuthor = usersById.get(reference.source.authorUuid)
        const targetAuthor = usersById.get(reference.target.authorUuid)
        const sourceTitle = reference.source.expressionTitle || getMarkdownSummary(getActionExpression([reference.source], reference.source.uuid).markdown) || `表达 ${getNodeCode(reference.source)}`
        const summary = getMarkdownSummary(reference.source.expressionMarkdown ?? reference.snapshot)
        return (
          <article className="group relative isolate min-w-0 px-1 py-4" key={reference.uuid} data-reference-id={reference.uuid}>
            <button className="absolute inset-0 z-0 w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left transition hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal" type="button"
              title={`查看引用：节点 ${getNodeCode(reference.source)} → ${getNodeCode(reference.target)}`} onClick={() => onExplore(reference)} />
            <div className="pointer-events-none relative">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm leading-6">
                {unreadTargetUuids?.has(reference.target.uuid) && <span className="size-1.5 shrink-0 rounded-full bg-signal" title="未读通知" />}
                <ProfileLink id={reference.target.authorUuid} profile={targetAuthor} />
                <span className="text-muted">引用了</span>
                <ProfileLink id={reference.source.authorUuid} profile={sourceAuthor} />
                <span className="text-muted">的表达</span>
                {reference.stance && <span className={`rounded-full border px-1.5 py-0.5 text-[10px] leading-4 ${reference.stance === 'reject' ? 'border-coral/30 text-coral' : reference.stance === 'doubt' ? 'border-warning/30 text-warning' : 'border-signal/30 text-signal'}`}>{stanceLabels[reference.stance]}</span>}
                {renderTrailing && <div className="pointer-events-auto relative z-10 ml-auto">{renderTrailing(reference)}</div>}
              </div>
              <p className="mt-2 break-words text-sm font-medium leading-6">{sourceTitle}</p>
              <blockquote className="mt-2 border-l-2 border-signal/25 pl-3">
                <p className="line-clamp-3 whitespace-pre-wrap text-sm leading-[1.85] text-copy"><HighlightedText text={searchQuery ? getSearchExcerpt(summary, searchQuery) : summary} query={searchQuery} /></p>
              </blockquote>
              {reference.opinion?.trim() && <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted">观点：{reference.opinion}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted">
                {renderContext && <div className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center leading-5">{renderContext(reference)}</div>}
                <time className="pointer-events-auto relative z-10 cursor-text" dateTime={reference.target.createdAt} title={formatFullPublicationTime(reference.target.createdAt)}>{formatPublicationTime(reference.target.createdAt)}</time>
                {showNodeCodes && <span className="pointer-events-auto relative z-10 cursor-text">{getNodeCode(reference.source)} → {getNodeCode(reference.target)}</span>}
                {showTypeBadge && <span className="pointer-events-auto relative z-10 ml-auto inline-flex items-center gap-1" title="这是表达之间的引用"><Link2 size={13} />引用</span>}
              </div>
            </div>
          </article>
        )
      })}
      {(showEnd ?? infinite) && <ListEnd ref={endRef} hasMore={infinite && hasMore} className="py-8" />}
    </div>
  )
}

function ProfileLink({ id, profile }: { id: string; profile?: UserProfile }) {
  const name = profile?.name ?? id
  return (
    <ProfilePreview profile={profile} userUuid={id} className="pointer-events-auto relative z-10 inline-flex max-w-full items-center gap-2 rounded-sm text-ink hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal">
      <Avatar profile={profile} label={name} size="compact" /><strong className="truncate text-sm font-medium">{name}</strong>
    </ProfilePreview>
  )
}
