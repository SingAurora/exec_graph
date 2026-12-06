import { useQuery } from '@tanstack/react-query'
import { Check, Plus } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import type { ProfileHighlightEntry } from '../../../entities/action/lib/profile-highlights'
import type { Graph } from '../../../entities/graph/model/types'
import { readProfileExpressions } from '../../../entities/profile/api/profiles'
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
    queryFn: ({ signal }) => readProfileExpressions(userUuid, signal, { keyword, page, pageSize: candidatePageSize }),
    enabled: active && Boolean(userUuid),
  })

  const entries = useMemo<ProfileHighlightEntry[]>(() => (
    (query.data?.items ?? [])
      .map((node) => ({ node, markdown: node.expressionMarkdown ?? '' }))
      .filter(({ markdown }) => Boolean(markdown.trim()))
  ), [query.data?.items])

  const graphsById = useMemo(() => new Map((query.data?.graphs ?? []).map((graph) => [graph.uuid, graph])), [query.data?.graphs])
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
            label="表达、图名或节点编号"
            value={input}
            onChange={setInput}
            onSubmit={() => submit(input)}
            onClear={() => { setInput(''); submit('') }}
          />
        </div>
        <button type="submit" className="primary-button">搜索</button>
      </form>
      <p className="mb-2 text-xs text-muted">{keyword ? '搜索结果' : '可选表达'} · 共 {total} 条</p>
      <div ref={scrollRef} className="max-h-[40dvh] overflow-x-hidden overflow-y-auto overscroll-contain pr-4 [scrollbar-gutter:stable]">
        {query.isLoading && <ListSkeleton rows={3} />}
        {query.isError && <p className="py-4 text-xs text-coral">{query.error instanceof Error ? query.error.message : '加载表达列表失败'}</p>}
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
                      title={alreadySelected ? '已在精选列表中' : '添加表达'}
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
