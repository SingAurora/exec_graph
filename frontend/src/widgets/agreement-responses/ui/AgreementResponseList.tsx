import { useMemo, type ReactNode } from 'react'
import { Mail } from 'lucide-react'
import { useInfiniteList } from '../../../shared/lib/useInfiniteList'
import { getReferenceAgreementAuthorUuid, getSatisfiedAgreementResponses } from '../../../entities/action/lib/agreement-responses'
import type { ActionReference } from '../../../entities/action/lib/references'
import type { ActionNode } from '../../../entities/action/model/types'
import { getAgreementThread } from '../../../entities/action/lib/agreement-thread'
import { getActionExpression } from '../../../entities/action/lib/expressions'
import type { UserProfile } from '../../../entities/profile/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getMarkdownImages } from '../../../shared/lib/document-images'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { Avatar } from '../../../shared/ui/Avatar'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { RecordThumbnails } from '../../../shared/ui/RecordThumbnails'
import { EmptyState, ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'

type Props = {
  references: ActionReference[]
  actions?: ActionNode[]
  users: UserProfile[]
  active: boolean
  infinite?: boolean
  searchQuery?: string
  presentation?: 'default' | 'feed'
  showEnd?: boolean
  onExplore: (reference: ActionReference) => void
  renderContext?: (reference: ActionReference) => ReactNode
}

/** 展示“谁以行动满足了谁的约定”；正文进入真实引用箭头，人物与图片保留独立交互。 */
export function AgreementResponseList({ references, actions, users, active, infinite = true, searchQuery, presentation = 'default', showEnd, onExplore, renderContext }: Props) {
  const feed = presentation === 'feed'
  const responses = useMemo(() => getSatisfiedAgreementResponses(references), [references])
  // 配图必须来自被满足的那份约定，不能借用回应行动或新设置的后续约定图片。
  const agreementImages = useMemo(() => new Map(responses.map((reference) => [reference.uuid, getMarkdownImages(reference.agreement.markdown)])), [responses])
  const usersById = useMemo(() => new Map(users.map((user) => [user.uuid, user])), [users])
  const threadNodes = useMemo(() => actions ?? [...new Map(references.flatMap((reference) => [reference.source, reference.target].map((node) => [node.uuid, node]))).values()], [actions, references])
  const expressionCounts = useMemo(() => new Map(responses.map((reference) => [reference.uuid,
    getAgreementThread(threadNodes, reference.target.uuid).filter(({ node }) => getActionExpression(threadNodes, node.uuid).markdown.trim()).length])), [responses, threadNodes])
  const { visibleCount, endRef, hasMore } = useInfiniteList({ itemCount: responses.length, infinite, active })

  if (!responses.length) return searchQuery?.trim()
    ? <EmptyState compact title="没有找到匹配的约定" description="换个关键词试试" />
    : <ListEmptyState />
  return (
    <div className="min-w-0">
      <section>
        {(infinite ? responses.slice(0, visibleCount) : responses).map((reference) => {
          const responder = usersById.get(reference.target.authorUuid)
          const agreementAuthorUuid = getReferenceAgreementAuthorUuid(reference)
          const agreementAuthor = usersById.get(agreementAuthorUuid)
          const origin = reference.agreement.sourceNode
          const inherited = origin && origin.uuid !== reference.source.uuid
          const viaAuthor = usersById.get(reference.source.authorUuid)
          const summary = getMarkdownSummary(reference.agreement.markdown)
          // 底层整条点击区域与上层资料／图片入口分离，避免嵌套按钮和点头像却误跳转图详情。
          return (
            <article className={`group relative isolate min-w-0 px-1 ${feed ? 'py-4' : 'py-5'}`} key={reference.uuid} data-reference-id={reference.uuid}>
              <button className="absolute inset-0 z-0 w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left transition hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal" type="button"
                title={`查看约定回应：节点 #${reference.source.number} → #${reference.target.number}`} onClick={() => onExplore(reference)} />
              <div className="pointer-events-none relative">
                {!feed && renderContext && <div className="pointer-events-auto relative z-10 mb-2 w-fit">{renderContext(reference)}</div>}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm leading-6">
                  <ProfileLink id={reference.target.authorUuid} profile={responder} />
                  <span className="text-muted">满足了</span>
                  <ProfileLink id={agreementAuthorUuid} profile={agreementAuthor} />
                  <span className="text-muted">的约定</span>
                </div>
                <blockquote className="mt-3 border-l-2 border-signal/25 pl-3">
                  <p className="post-summary-clamp text-sm leading-[1.85] text-copy"><HighlightedText text={searchQuery ? getSearchExcerpt(summary, searchQuery) : summary} query={searchQuery} /></p>
                </blockquote>
                <RecordThumbnails images={agreementImages.get(reference.uuid) ?? []} />
                {!feed && inherited && <p className="pointer-events-auto relative z-10 mt-2 cursor-text text-xs leading-5 text-muted">经由{viaAuthor?.name ?? reference.source.authorUuid}的节点 #{reference.source.number} · 约定来源 #{origin.number}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted">
                  <time className="pointer-events-auto relative z-10 cursor-text" dateTime={reference.target.createdAt} title={formatFullPublicationTime(reference.target.createdAt)}>{formatPublicationTime(reference.target.createdAt)}</time>
                  {!feed && <span className="pointer-events-auto relative z-10 cursor-text">节点 #{reference.target.number}</span>}
                  {feed && renderContext && <div className="pointer-events-auto relative z-10 min-w-0 max-w-full">{renderContext(reference)}</div>}
                </div>
                <div className="pointer-events-auto relative z-10 mt-1 flex justify-end">
                  <span className="inline-flex items-center gap-1 text-xs leading-5 text-muted" title={`当前表达回复串包含 ${expressionCounts.get(reference.uuid) ?? 0} 条表达`}>
                    <Mail size={13} />{expressionCounts.get(reference.uuid) ?? 0}
                  </span>
                </div>
              </div>
            </article>
          )
        })}
      </section>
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
