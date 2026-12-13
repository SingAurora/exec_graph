import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Target } from 'lucide-react'
import { useState, type RefObject } from 'react'
import {
  createProblem,
  problemKeys,
  readProblems,
} from '../../../entities/problem/api/problems'
import type { ProblemFeedSort, ProblemPage, ProblemView } from '../../../entities/problem/model/types'
import { ProblemListRow } from '../../../entities/problem/ui/ProblemListRow'
import { CreateProblemDialog, type ProblemFormValues } from '../../../features/problem/ui/CreateProblemDialog'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'

type ProblemListTabProps = {
  graphUuid: string
  active: boolean
  searchQuery?: string
  sort?: ProblemFeedSort
  canCreate?: boolean
  createOpen: boolean
  createButtonRef?: RefObject<HTMLButtonElement | null>
  onOpenCreate: () => void
  onCloseCreate: () => void
  onOpenProblem: (problemUuid: string) => void
}

/** 图详情页的「问题」列表，激活时按关键词与排序读取当前图的问题，并承载发起问题弹窗。 */
export function ProblemListTab({
  graphUuid,
  active,
  searchQuery = '',
  sort = 'answers',
  canCreate = true,
  createOpen,
  createButtonRef,
  onOpenCreate,
  onCloseCreate,
  onOpenProblem,
}: ProblemListTabProps) {
  const client = useQueryClient()
  const normalizedQuery = searchQuery.trim()
  const scopeKey = `${normalizedQuery}:${sort}`
  const [pagination, setPagination] = useState({ scope: scopeKey, page: 1 })
  const page = pagination.scope === scopeKey ? pagination.page : 1
  const setPage = (nextPage: number) => setPagination({ scope: scopeKey, page: Math.max(1, nextPage) })

  const query = useQuery<ProblemPage>({
    queryKey: problemKeys.list(graphUuid, page, normalizedQuery, sort),
    queryFn: ({ signal }) => readProblems(graphUuid, page, 20, signal, normalizedQuery || undefined, sort),
    enabled: active,
  })

  const createMutation = useMutation({
    mutationFn: (values: ProblemFormValues) => createProblem({ graphUuid, ...values }),
    onSuccess(created: ProblemView) {
      onCloseCreate()
      void client.invalidateQueries({ queryKey: ['problems', 'list', graphUuid] })
      void client.invalidateQueries({ queryKey: ['graphs'] })
      onOpenProblem(created.uuid)
    },
  })

  return (
    <div className="grid gap-3 pb-10">
      {normalizedQuery && !query.isLoading && !query.isError && query.data && (
        <p className="text-xs leading-5 text-muted">找到 {query.data.total} 个问题</p>
      )}

      {query.isLoading ? (
        <ListSkeleton rows={4} />
      ) : query.isError ? (
        <div className="empty-state">
          <p>{query.error instanceof Error ? query.error.message : '问题列表读取失败'}</p>
          <button type="button" className="quiet-button" onClick={() => { void query.refetch() }}>重试</button>
        </div>
      ) : !query.data?.items.length ? (
        normalizedQuery ? (
          <EmptyState compact title="没有找到匹配的问题" description="换个关键词试试" />
        ) : (
          <div className="rounded-xl border border-dashed border-line bg-surface/60 px-6 py-12 text-center">
            <Target size={24} className="mx-auto text-muted" />
            <p className="mt-3 text-sm font-medium text-ink">这张引文图还没有发起问题</p>
            <p className="mt-1 text-xs leading-5 text-muted">
              {canCreate ? '你可以发起一个明确命题与演进规则，邀请大家用本引文图的行动与观点来回应。' : '当前引文图暂无公开问题。'}
            </p>
            {canCreate && (
              <button type="button" className="primary-button mt-4" onClick={onOpenCreate}>
                <Plus size={15} />
                发起第一个问题
              </button>
            )}
          </div>
        )
      ) : (
        <div className="grid gap-3">
          <section className="divide-y divide-line/60">
            {query.data.items.map((problem) => (
              <ProblemListRow
                key={problem.uuid}
                problem={problem}
                searchQuery={normalizedQuery || undefined}
                onOpen={() => onOpenProblem(problem.uuid)}
              />
            ))}
          </section>

          {(page > 1 || query.data.hasMore) && (
            <div className="flex items-center justify-end gap-2 pt-2">
              {page > 1 && (
                <button type="button" className="quiet-button" onClick={() => setPage(page - 1)}>
                  上一页
                </button>
              )}
              {query.data.hasMore && (
                <button type="button" className="quiet-button" onClick={() => setPage(page + 1)}>
                  下一页
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {canCreate && createOpen && (
        <CreateProblemDialog
          returnFocusRef={createButtonRef}
          onClose={onCloseCreate}
          onSubmit={async (values) => {
            await createMutation.mutateAsync(values)
          }}
        />
      )}
    </div>
  )
}
