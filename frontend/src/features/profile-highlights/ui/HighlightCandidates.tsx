import { useQuery } from '@tanstack/react-query'
import { Check, Plus } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import type { ProfileHighlightEntry } from '../../../entities/profile/lib/profile-highlights'
import { readProfileExpressionPage } from '../../../entities/expression/api/expressions'
import type { Graph } from '../../../entities/graph/model/types'
import { ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { Pagination } from '../../../shared/ui/Pagination'
import { SearchInput } from '../../../shared/ui/SearchInput'

const candidatePageSize = 10

/** 远端检索并分页浏览本人全部已发布表达，突破前 50 条限制。 */
export function HighlightCandidates({ userUuid, active, selectedIds, full, onAdd, renderEntry }: {
  userUuid: string
  active: boolean
  selectedIds: string[]
  full: boolean
  onAdd: (entry: ProfileHighlightEntry, graph?: Graph) => void
  renderEntry: (entry: ProfileHighlightEntry, graph?: Graph, keyword?: string) => ReactNode
}) {
  const [input, setInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const scrollRef = useRef<HTMLDivElement>(null)

  const query = useQuery({
    queryKey: ['profiles', userUuid, 'highlight-candidates', keyword, page],
    queryFn: ({ signal }) => readProfileExpressionPage(userUuid, { keyword, page, pageSize: candidatePageSize, signal }),
    enabled: active && Boolean(userUuid),
  })

  const entries = useMemo<ProfileHighlightEntry[]>(() => (
    (query.data?.items ?? [])
      .map((expr, idx) => ({
        node: {
          uuid: expr.uuid,
          graphUuid: expr.graphUuid,
          number: idx + 1,
          authorUuid: expr.authorUuid,
          markdown: expr.markdown,
          expressionTitle: expr.title,
          expressionMarkdown: expr.markdown,
          citationCount: expr.citationCount,
          images: [],
          conversation: [],
          createdAt: expr.createdAt,
          branchOrder: 1,
        },
        markdown: expr.markdown,
      }))
      .filter(({ markdown }) => Boolean(markdown.trim()))
  ), [query.data?.items])

  const graphsById = useMemo(() => {
    const map = new Map<string, Graph>()
    for (const expr of query.data?.items ?? []) {
      if (!map.has(expr.graphUuid)) {
        map.set(expr.graphUuid, {
          uuid: expr.graphUuid,
          title: expr.graphTitle || '引文图',
          description: '',
          ownerUuid: expr.authorUuid,
          participantUuids: [],
          createdAt: expr.createdAt,
          updatedAt: expr.updatedAt,
        })
      }
    }
    return map
  }, [query.data?.items])
  const total = query.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / candidatePageSize))
  const currentPage = Math.min(page, pageCount)

  const submit = (next: string) => {
    setKeyword(next.trim())
    setPage(1)
    scrollRef.current?.scrollTo({ top: 0 })
  }

  return (
    <section id="highlight-candidates" hidden={!active}>
      <form className="mb-3 flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); submit(input) }}>
        <div className="min-w-0 flex-1">
          <SearchInput
            size="wide"
            label="观点标题、正文或引文图名"
            value={input}
            onChange={setInput}
            onSubmit={() => submit(input)}
            onClear={() => { setInput(''); submit('') }}
          />
        </div>
        <button type="submit" className="primary-button">搜索</button>
      </form>
      <p className="mb-2 text-xs text-muted">{keyword ? '搜索结果' : '可选观点'} · 共 {total} 条</p>
      <div ref={scrollRef} className="max-h-[40dvh] overflow-x-hidden overflow-y-auto overscroll-contain thin-scroll pr-4 [scrollbar-gutter:stable]">
        {query.isLoading && <ListSkeleton rows={3} />}
        {query.isError && (
          <div className="flex items-center justify-between gap-3 py-4 text-xs text-coral">
            <span>{query.error instanceof Error ? query.error.message : '加载观点列表失败'}</span>
            <button type="button" className="quiet-button !h-7 !px-2.5 text-xs" onClick={() => { void query.refetch() }}>
              重新加载
            </button>
          </div>
        )}
        {!query.isLoading && !query.isError && !entries.length && <ListEmptyState compact />}
        {entries.length > 0 && (
          <ul className="divide-y divide-line">
            {entries.map((entry) => {
              const graph = graphsById.get(entry.node.graphUuid)
              const alreadySelected = selectedIds.includes(entry.node.uuid)
              return (
                <li key={entry.node.uuid} className="py-3">
                  {renderEntry(entry, graph, keyword)}
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      className="icon-button"
                      title={alreadySelected ? '已在精选列表中' : '添加观点'}
                      disabled={full || alreadySelected}
                      onClick={() => onAdd(entry, graph)}
                    >
                      {alreadySelected ? <Check size={16} /> : <Plus size={16} />}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {total > candidatePageSize && (
        <Pagination
          currentPage={currentPage}
          pageCount={pageCount}
          onChange={(next) => { setPage(next); scrollRef.current?.scrollTo({ top: 0 }) }}
        />
      )}
    </section>
  )
}
