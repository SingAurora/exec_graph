import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ActionReference } from '../../../entities/action/lib/references'
import type { ActionDocumentMode, ActionNode } from '../../../entities/action/model/types'
import { searchGraphCitations, searchGraphDocuments, searchGraphParticipants } from '../../../features/search-graph/lib/search'
import type { GraphSearchCriteria, GraphSearchScope } from '../../../features/search-graph/model/types'
import { GraphSearchForm } from '../../../features/search-graph/ui/GraphSearchForm'
import type { UserProfile } from '../../../entities/profile/model/types'
import { Pagination } from '../../../shared/ui/Pagination'
import { EmptyState, ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ActionPostList } from '../../action-posts/ui/ActionPostList'
import { CitationList } from '../../citation-list/ui/CitationList'
import { UserSearchResults } from './UserSearchResults'

type Props = {
  scope: GraphSearchScope
  graphUuid: string
  active: boolean
  actions: ActionNode[]
  users: UserProfile[]
  filterUsers: UserProfile[]
  onExplore: (node: ActionNode, mode: ActionDocumentMode) => void
  onExploreReference?: (reference: ActionReference) => void
}

const pageSize = 6
const labels: Record<GraphSearchScope, string> = { expressions: '表达', citations: '引用', actions: '行动', users: '用户' }

/** Owns one category's draft, submitted criteria, pagination and retained result components. */
export function GraphSearchPanel({ scope, graphUuid, active, actions, users, filterUsers, onExplore, onExploreReference }: Props) {
  const [draft, setDraft] = useState<GraphSearchCriteria>({ keyword: '' })
  const [submitted, setSubmitted] = useState<GraphSearchCriteria | null>(null)
  const [page, setPage] = useState(1)
  const resultsRef = useRef<HTMLParagraphElement>(null)
  const pendingFocus = useRef(false)
  const mode = scope === 'expressions' ? 'expression' : 'objective'
  const documents = useMemo(() => submitted && (scope === 'expressions' || scope === 'actions')
    ? searchGraphDocuments(actions, graphUuid, submitted.keyword, mode, submitted.authorUuid) : [], [actions, graphUuid, submitted, mode, scope])
  const citations = useMemo(() => submitted && scope === 'citations'
    ? searchGraphCitations(actions, graphUuid, submitted.keyword, submitted.stance, submitted.authorUuid) : [], [actions, graphUuid, submitted, scope])
  const participants = useMemo(() => submitted && scope === 'users'
    ? searchGraphParticipants(actions, users, graphUuid, submitted.keyword) : [], [actions, users, graphUuid, submitted, scope])
  const actionCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const action of actions) if (action.graphUuid === graphUuid) counts.set(action.authorUuid, (counts.get(action.authorUuid) ?? 0) + 1)
    return counts
  }, [actions, graphUuid])
  const count = scope === 'users' ? participants.length : scope === 'citations' ? citations.length : documents.length
  const pageCount = Math.max(1, Math.ceil(count / pageSize))
  const currentPage = Math.min(page, pageCount)
  const startIndex = (currentPage - 1) * pageSize

  useLayoutEffect(() => {
    if (!active || !pendingFocus.current) return
    pendingFocus.current = false
    const frame = requestAnimationFrame(() => {
      const results = resultsRef.current
      if (!results) return
      results.focus({ preventScroll: true })
      const bounds = results.getBoundingClientRect()
      if (bounds.top < 44 || bounds.bottom > window.innerHeight) window.scrollTo({ top: window.scrollY + bounds.top - 60, behavior: 'instant' })
    })
    return () => cancelAnimationFrame(frame)
  }, [active, submitted, currentPage])

  const submit = () => {
    pendingFocus.current = true
    setPage(1)
    setSubmitted({ ...draft, keyword: draft.keyword.trim() })
  }
  const reset = () => { setDraft({ keyword: '' }); setSubmitted(null); setPage(1); pendingFocus.current = false }
  const changePage = (next: number) => {
    if (next === currentPage || next < 1 || next > pageCount) return
    pendingFocus.current = true
    setPage(next)
  }

  return (
    <div className="pt-4">
      <GraphSearchForm scope={scope} criteria={draft} users={filterUsers} onChange={setDraft} onSubmit={submit} onReset={reset} />
      {!submitted && <EmptyState title="搜索图内内容" description="输入关键词或选择参与者后开始搜索。" />}
      {submitted && <>
        <p ref={resultsRef} tabIndex={-1} className="mt-5 text-xs leading-5 text-muted outline-none">找到 {count} {scope === 'users' ? '位参与用户' : `条${labels[scope]}`}</p>
        {!count ? <ListEmptyState />
          : scope === 'users' ? <UserSearchResults users={participants.slice(startIndex, startIndex + pageSize)} graphUuid={graphUuid} actionCounts={actionCounts} query={submitted.keyword} showEnd={currentPage === pageCount} />
            : scope === 'citations' ? <CitationList references={citations.slice(startIndex, startIndex + pageSize)} users={users} active={active} infinite={false} searchQuery={submitted.keyword} showEnd={currentPage === pageCount} onExplore={(reference) => onExploreReference ? onExploreReference(reference) : onExplore(reference.target, 'expression')} onOpenSource={(reference) => onExplore(reference.source, 'expression')} />
              : <ActionPostList nodes={documents.slice(startIndex, startIndex + pageSize)} actions={actions} users={users} mode={mode} onExplore={onExplore} searchQuery={submitted.keyword} showEnd={currentPage === pageCount} />}
        {pageCount > 1 && <Pagination currentPage={currentPage} pageCount={pageCount} onChange={changePage} />}
      </>}
    </div>
  )
}
