import { useContext, useMemo, type ReactNode } from 'react'
import { Heart, MessageCircle } from 'lucide-react'
import { QueryClientContext, useQuery } from '@tanstack/react-query'
import { useInfiniteList } from '../../../shared/lib/useInfiniteList'
import { getActionExpression, getActionExpressionOrigin } from '../../../entities/action/lib/expressions'
import { getActionLevels } from '../../../entities/action/lib/levels'
import { getActionContextIds } from '../../../entities/action/lib/graph'
import type { ActionDocumentMode, ActionNode } from '../../../entities/action/model/types'
import { ExpressionSource } from '../../../entities/action/ui/ExpressionContent'
import type { UserProfile } from '../../../entities/profile/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { Avatar } from '../../../shared/ui/Avatar'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { RecordThumbnails } from '../../../shared/ui/RecordThumbnails'
import { EmptyState, ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { readExpressionEngagement, type ExpressionEngagement } from '../../../entities/engagement/api/engagement'

type ActionPostListProps = {
  nodes: ActionNode[]
  actions: ActionNode[]
  users: UserProfile[]
  mode: ActionDocumentMode
  searchQuery?: string
  infinite?: boolean
  active?: boolean
  presentation?: 'default' | 'feed'
  showEnd?: boolean
  onExplore: (node: ActionNode, mode: ActionDocumentMode) => void
  renderContext?: (node: ActionNode) => ReactNode
}

const emptyEngagement = new Map<string, ExpressionEngagement>()

/** 表达／行动共用内容条目；文档、用户资料和图片各有独立入口，不互相触发跳转。 */
export function ActionPostList(props: ActionPostListProps) {
  const client = useContext(QueryClientContext)
  if (!client) return <ActionPostListView {...props} engagementById={emptyEngagement} />
  return <ActionPostListWithStats {...props} />
}

function ActionPostListWithStats(props: ActionPostListProps) {
  const sourceIds = useMemo(() => props.mode === 'expression'
    ? [...new Set(props.nodes.map((node) => getActionExpression(props.actions, node.uuid).sourceNode?.uuid ?? node.uuid))]
    : [], [props.actions, props.mode, props.nodes])
  const engagement = useQuery({ queryKey: ['expression-engagement', sourceIds], queryFn: ({ signal }) => readExpressionEngagement(sourceIds, signal), enabled: sourceIds.length > 0 })
  const engagementById = useMemo<Map<string, ExpressionEngagement>>(() => new Map((engagement.data ?? []).map((item) => [item.expressionNodeUuid, item])), [engagement.data])
  return <ActionPostListView {...props} engagementById={engagementById} />
}

function ActionPostListView({ nodes, actions, users, mode, searchQuery, infinite = false, active = true, showEnd, onExplore, renderContext, engagementById }: ActionPostListProps & { engagementById: Map<string, ExpressionEngagement> }) {
  const levels = useMemo(() => getActionLevels(actions), [actions])
  const contextCounts = useMemo(() => mode === 'expression'
    ? new Map(nodes.map((node) => [node.uuid, getActionContextIds(actions.filter((action) => action.graphUuid === node.graphUuid), node.uuid).size]))
    : new Map<string, number>(), [actions, nodes, mode])
  const { visibleCount, endRef, hasMore } = useInfiniteList({ itemCount: nodes.length, infinite, active })

  if (!nodes.length) return searchQuery?.trim()
    ? <EmptyState compact title={mode === 'expression' ? '没有找到匹配的表达' : '没有找到匹配的行动'} description="换个关键词试试" />
    : <ListEmptyState />
  return (
    <div className="min-w-0">
      <section>
        {(infinite ? nodes.slice(0, visibleCount) : nodes).map((node) => <ActionPostItem key={node.uuid} node={node} level={levels.get(node.uuid)} contextCount={contextCounts.get(node.uuid)} engagement={mode === 'expression' ? engagementById.get(getActionExpression(actions, node.uuid).sourceNode?.uuid ?? node.uuid) : undefined} actions={actions} users={users} mode={mode} searchQuery={searchQuery} onExplore={onExplore} renderContext={renderContext} />)}
      </section>
      {(showEnd ?? infinite) && <ListEnd ref={endRef} hasMore={infinite && hasMore} className="py-8" />}
    </div>
  )
}

function ActionPostItem({ node, level, contextCount, engagement, actions, users, mode, searchQuery, onExplore, renderContext }: Omit<ActionPostListProps, 'nodes' | 'infinite' | 'active'> & { node: ActionNode; level: number | undefined; contextCount?: number; engagement?: { likeCount: number; commentCount: number } }) {
  const author = users.find((user) => user.uuid === node.authorUuid)
  const expression = mode === 'expression' ? getActionExpression(actions, node.uuid) : undefined
  const sourceAuthorUuid = expression?.sourceNode?.expressionSupplement?.authorUuid ?? expression?.sourceNode?.authorUuid
  const sourceAuthor = users.find((user) => user.uuid === sourceAuthorUuid)
  const expressionTitle = expression?.sourceNode?.expressionTitle || node.expressionTitle
  const previewImages = expression ? (expression.markdown.trim() ? expression.sourceNode?.images ?? [] : []) : node.images
  const markdown = expression?.markdown ?? node.objectiveMarkdown ?? node.markdown
  const summary = getMarkdownSummary(markdown)
  const excerpt = searchQuery ? getSearchExcerpt(summary, searchQuery) : summary
  const openDocument = () => onExplore(node, mode)
  const documentLabel = mode === 'expression' ? '表达' : '行动'
  return (
    <article className="group relative isolate min-w-0 px-1 py-4" data-node-id={node.uuid}>
      <button className="absolute inset-0 z-0 w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left transition hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal" type="button" title={`阅读全文：${documentLabel}`} onClick={openDocument} />
      <div className="pointer-events-none relative">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs leading-5 text-muted">
          <ProfilePreview profile={author} userUuid={node.authorUuid} className="pointer-events-auto relative z-10 inline-flex items-center gap-2 rounded-sm text-ink hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal">
            <Avatar profile={author} label={(author?.name ?? node.authorUuid).slice(0, 1)} size="compact" /><strong className="text-sm font-medium">{author?.name ?? node.authorUuid}</strong>
          </ProfilePreview>
          <time className="pointer-events-auto relative z-10 cursor-text" dateTime={node.createdAt} title={formatFullPublicationTime(node.createdAt)}>{formatPublicationTime(node.createdAt)}</time>{level !== undefined && <span className="pointer-events-auto relative z-10 cursor-text">第{level}层</span>}
        </div>
        {mode === 'expression' && expressionTitle && <h3 className="mt-2 truncate text-base font-semibold leading-[1.6] tracking-[-.02em] group-hover:text-signal" title={expressionTitle}><HighlightedText text={expressionTitle} query={searchQuery} /></h3>}
        <div className={`${mode === 'expression' && expressionTitle ? 'mt-2' : 'mt-3'}`}>
          {expression && <ExpressionSource origin={getActionExpressionOrigin(actions, node.uuid)} />}
          <p className={`line-clamp-2 text-sm leading-[1.85] ${summary ? 'text-copy' : 'text-muted'}`}><HighlightedText text={excerpt || `暂无${documentLabel}`} query={searchQuery} /></p>
          <RecordThumbnails images={previewImages} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted">
          {expression && sourceAuthorUuid && sourceAuthorUuid !== node.authorUuid && <span>沿用{sourceAuthor?.name ?? sourceAuthorUuid}的表达</span>}
          {renderContext && <div className="pointer-events-auto relative z-10 min-w-0 max-w-full">{renderContext(node)}</div>}
          {contextCount !== undefined && <span>{contextCount} 次行动支撑</span>}
        </div>
        {mode === 'expression' && engagement && (engagement.likeCount > 0 || engagement.commentCount > 0) && <div className="mt-1 flex items-center gap-3 text-xs leading-5 text-muted">
          <span className="inline-flex items-center gap-1"><Heart size={12} />{engagement.likeCount}</span>
          <span className="inline-flex items-center gap-1"><MessageCircle size={12} />{engagement.commentCount}</span>
        </div>}
      </div>
    </article>
  )
}
