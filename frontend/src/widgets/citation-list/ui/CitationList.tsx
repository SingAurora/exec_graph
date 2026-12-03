import { useMemo, type ReactNode } from 'react'
import { Link2 } from 'lucide-react'
import { useInfiniteList } from '../../../shared/lib/useInfiniteList'
import type { ActionReference } from '../../../entities/action/lib/references'
import { getActionExpression } from '../../../entities/action/lib/expressions'
import type { UserProfile } from '../../../entities/profile/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getNodeCode } from '../../../entities/action/lib/node-code'
import { findFirstTermMatch, getSearchExcerpt } from '../../../shared/lib/search'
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
  dividers?: boolean
  unreadTargetUuids?: Set<string>
  onExplore: (reference: ActionReference) => void
  onOpenSource?: (reference: ActionReference) => void
  renderContext?: (reference: ActionReference) => ReactNode
  renderTrailing?: (reference: ActionReference) => ReactNode
}

const stanceLabels = { adopt: '认可', doubt: '质疑', reject: '反对' } as const
const stanceBadgeClass = {
  adopt: 'border-adopt/30 text-adopt',
  doubt: 'border-warning/30 text-warning',
  reject: 'border-coral/30 text-coral',
} as const
const stanceBorderClass = {
  adopt: 'border-adopt/45',
  doubt: 'border-warning/50',
  reject: 'border-coral/50',
} as const

/** 引用栏目展示行为记录：首行突出“谁以何态度引用了谁”，第二行独立展示源表达标题，下方展示观点。 */
export function CitationList({ references, users, active, infinite = true, searchQuery, showEnd, showNodeCodes = false, showTypeBadge = false, dividers = true, unreadTargetUuids, onExplore, onOpenSource, renderContext, renderTrailing }: Props) {
  const citations = useMemo(() => references.filter((reference) => reference.isCitation), [references])
  const usersById = useMemo(() => new Map(users.map((user) => [user.uuid, user])), [users])
  const { visibleCount, endRef, hasMore } = useInfiniteList({ itemCount: citations.length, infinite, active })

  if (!citations.length) {
    return (
      searchQuery?.trim()
        ? <EmptyState compact title="没有找到匹配的引用" description="换个关键词试试" />
        : <ListEmptyState />
    )
  }

  return (
    <div className="min-w-0">
      <section className={dividers ? 'divide-y divide-line/60' : undefined}>
        {(infinite ? citations.slice(0, visibleCount) : citations).map((reference) => {
          const sourceAuthor = usersById.get(reference.source.authorUuid)
          const targetAuthor = usersById.get(reference.target.authorUuid)
          const sourceAuthorName = sourceAuthor?.name ?? reference.source.authorUuid
          const sourceTitle = reference.source.expressionTitle?.trim() || ''
          const rawSnapshot = reference.snapshot?.trim()
            ? reference.snapshot
            : (reference.source.expressionMarkdown ?? getActionExpression([reference.source], reference.source.uuid).markdown)
          const summary = getMarkdownSummary(rawSnapshot)
          const opinion = reference.opinion?.trim() || ''
          const trimmedQuery = searchQuery?.trim() || ''
          const showSnapshotSearchHit = Boolean(
            sourceTitle
            && summary
            && trimmedQuery
            && findFirstTermMatch(summary, trimmedQuery) !== -1
            && findFirstTermMatch(opinion, trimmedQuery) === -1
            && findFirstTermMatch(sourceTitle, trimmedQuery) === -1,
          )
          const sourceText = sourceTitle || (trimmedQuery ? getSearchExcerpt(summary, trimmedQuery) : summary)
          return (
            <article className={`group relative isolate min-w-0 ${dividers ? 'py-4' : 'px-1 py-3.5'}`} key={reference.uuid} data-reference-id={reference.uuid}>
              <button
                className={`absolute z-0 w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-signal ${dividers ? 'inset-x-0 inset-y-1 focus-visible:-outline-offset-2' : 'inset-0 focus-visible:outline-offset-2'}`}
                type="button"
                title={`查看引用详情：节点 ${getNodeCode(reference.source)} → ${getNodeCode(reference.target)}`}
                onClick={() => onExplore(reference)}
              />
              <div className="pointer-events-none relative">
                <div className="flex items-start gap-2.5">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm leading-6">
                    {unreadTargetUuids?.has(reference.target.uuid) && <span className="size-1.5 shrink-0 rounded-full bg-coral" title="未读通知" />}
                    <ProfileLink id={reference.target.authorUuid} profile={targetAuthor} />
                    {reference.stance && <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 ${stanceBadgeClass[reference.stance]}`}>{stanceLabels[reference.stance]}</span>}
                    <span className="shrink-0 text-muted">了</span>
                    <ProfilePreview profile={sourceAuthor} userUuid={reference.source.authorUuid} className="pointer-events-auto relative z-10 inline-flex max-w-full items-center rounded-sm text-copy hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal">
                      <span className="truncate font-medium">{sourceAuthorName}</span>
                    </ProfilePreview>
                  </div>
                  {renderTrailing && <div className="pointer-events-auto relative z-10 ml-auto shrink-0">{renderTrailing(reference)}</div>}
                </div>
                {sourceText && (
                  <div className="mt-1.5 flex min-w-0 items-center gap-1.5 text-sm leading-6">
                    <Link2 size={13} className="shrink-0 text-muted" />
                    {onOpenSource ? (
                      <button
                        type="button"
                        onClick={() => onOpenSource(reference)}
                        title={`查看被引用表达：${sourceTitle || sourceText}`}
                        className={`pointer-events-auto relative z-10 min-w-0 cursor-pointer truncate rounded-sm border-0 bg-transparent p-0 text-left transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${sourceTitle ? 'font-medium text-ink' : 'text-copy'}`}
                      >
                        <HighlightedText text={sourceText} query={trimmedQuery} />
                      </button>
                    ) : (
                      <span className={`min-w-0 truncate transition-colors group-hover:text-signal ${sourceTitle ? 'font-medium text-ink' : 'text-copy'}`}>
                        <HighlightedText text={sourceText} query={trimmedQuery} />
                      </span>
                    )}
                  </div>
                )}
                {opinion && (
                  <p className={`mt-2 line-clamp-2 whitespace-pre-wrap border-l-2 pl-3 text-sm leading-[1.75] text-copy transition-colors group-hover:text-ink ${reference.stance ? stanceBorderClass[reference.stance] : 'border-signal/40'}`}>
                    <HighlightedText text={trimmedQuery ? getSearchExcerpt(opinion, trimmedQuery) : opinion} query={trimmedQuery} />
                  </p>
                )}
                {showSnapshotSearchHit && (
                  <p className="mt-1.5 line-clamp-1 pl-3.5 text-xs leading-5 text-muted">
                    原文命中：<HighlightedText text={getSearchExcerpt(summary, trimmedQuery)} query={trimmedQuery} />
                  </p>
                )}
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
      </section>
      {(showEnd ?? infinite) && <ListEnd ref={endRef} hasMore={infinite && hasMore} className={dividers ? 'py-7' : 'py-8'} />}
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
