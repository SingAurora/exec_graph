import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ActionReference } from '../../../entities/action/lib/references'
import { searchActions, searchCitationReferences, searchExpressions } from '../../../entities/action/lib/search'
import type { ActionDocumentMode, ActionNode } from '../../../entities/action/model/types'
import { getGraphActivity } from '../../../entities/graph/lib/activity'
import { searchGraphs } from '../../../entities/graph/lib/search'
import type { ProfileSearchCriteria, ProfileSearchScope } from '../../../features/search-profile/model/types'
import { ProfileSearchForm } from '../../../features/search-profile/ui/ProfileSearchForm'
import type { Graph } from '../../../entities/graph/model/types'
import type { UserProfile } from '../../../entities/profile/model/types'
import { Pagination } from '../../../shared/ui/Pagination'
import { ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ActionPostList } from '../../action-posts/ui/ActionPostList'
import { CitationList } from '../../citation-list/ui/CitationList'
import { GraphList } from '../../graphs/GraphList'

type Props = {
  scope: ProfileSearchScope
  active: boolean
  expressions: ActionNode[]
  citations?: ActionReference[]
  actions: ActionNode[]
  allActions: ActionNode[]
  graphs?: Graph[]
  users: UserProfile[]
  profileUuid?: string
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenReference?: (reference: ActionReference) => void
  onOpenGraph: (id: string) => void
  renderContext: (node: ActionNode) => ReactNode
  renderCitationContext?: (reference: ActionReference) => ReactNode
}
const pageSize = 6
const labels: Record<ProfileSearchScope, string> = { expressions: '表达', citations: '引用', actions: '行动', graphs: '图' }
const emptyCriteria: ProfileSearchCriteria = { keyword: '' }

/** Retains one category's draft, submitted results and page without filtering the normal profile lists. */
export function ProfileSearchPanel({ scope, active, expressions, citations = [], actions, allActions, graphs, users, onOpenNode, onOpenReference, onOpenGraph, renderContext, renderCitationContext }: Props) {
  const [draft, setDraft] = useState(emptyCriteria)
  const [submitted, setSubmitted] = useState<ProfileSearchCriteria | null>(null)
  const [page, setPage] = useState(1)
  const resultsRef = useRef<HTMLParagraphElement>(null)
  const pendingFocus = useRef(false)
  const documents = useMemo(() => !submitted ? [] : scope === 'expressions'
    ? searchExpressions(expressions, allActions, submitted.keyword)
    : scope === 'actions' ? searchActions(actions, submitted.keyword) : [], [scope, submitted, expressions, actions, allActions])
  const citationMatches = useMemo(() => submitted && scope === 'citations'
    ? searchCitationReferences(citations, submitted.keyword, submitted.stance)
    : [], [submitted, scope, citations])
  const graphMatches = useMemo(() => submitted && scope === 'graphs' ? searchGraphs(graphs ?? [], submitted.keyword) : [], [submitted, scope, graphs])
  const count = scope === 'graphs' ? graphMatches.length : scope === 'citations' ? citationMatches.length : documents.length
  const pageCount = Math.max(1, Math.ceil(count / pageSize))
  const currentPage = Math.min(page, pageCount)
  const start = (currentPage - 1) * pageSize

  useLayoutEffect(() => {
    if (!active || !pendingFocus.current) return
    pendingFocus.current = false
    const results = resultsRef.current
    if (!results) return
    results.focus({ preventScroll: true })
    const bounds = results.getBoundingClientRect()
    if (bounds.top < 60 || bounds.bottom > window.innerHeight) window.scrollTo({ top: window.scrollY + bounds.top - 60, behavior: 'instant' })
  }, [active, submitted, currentPage])

  return (
    <div className="pt-4">
      <ProfileSearchForm scope={scope} criteria={draft} onChange={setDraft}
        onSubmit={() => { pendingFocus.current = true; setPage(1); setSubmitted({ ...draft, keyword: draft.keyword.trim() }) }}
        onReset={() => { setDraft(emptyCriteria); setSubmitted(null); setPage(1); pendingFocus.current = false }} />
      {submitted && <>
        <p ref={resultsRef} tabIndex={-1} className="mt-5 text-xs leading-5 text-muted outline-none">找到 {count} {scope === 'graphs' ? '个' : '条'}{labels[scope]}</p>
        {!count ? <ListEmptyState />
          : scope === 'graphs' ? <GraphList items={graphMatches.slice(start, start + pageSize).map((graph) => getGraphActivity(graph, allActions))} searchQuery={submitted.keyword} onOpen={onOpenGraph} showEnd={currentPage === pageCount} />
            : scope === 'citations' ? <CitationList references={citationMatches.slice(start, start + pageSize)} users={users} active={active} infinite={false} searchQuery={submitted.keyword} showEnd={currentPage === pageCount} onExplore={(reference) => onOpenReference ? onOpenReference(reference) : onOpenNode(reference.target, 'expression')} onOpenSource={(reference) => onOpenNode(reference.source, 'expression')} renderContext={renderCitationContext} />
              : <ActionPostList nodes={documents.slice(start, start + pageSize)} actions={allActions} users={users} mode={scope === 'expressions' ? 'expression' : 'objective'} searchQuery={submitted.keyword} onExplore={onOpenNode} renderContext={renderContext} showEnd={currentPage === pageCount} />}
        {pageCount > 1 && <Pagination currentPage={currentPage} pageCount={pageCount} onChange={(next) => { pendingFocus.current = true; setPage(next) }} />}
      </>}
    </div>
  )
}
