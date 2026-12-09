import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Target } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  createProblem,
  problemKeys,
  readProblems,
} from '../../../entities/problem/api/problems'
import type { ProblemPage, ProblemView } from '../../../entities/problem/model/types'
import { ProblemListRow } from '../../../entities/problem/ui/ProblemListRow'
import { CreateProblemDialog, type ProblemFormValues } from '../../../features/problem/ui/CreateProblemDialog'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'

type ProblemListTabProps = {
  graphUuid: string
  active: boolean
  signedIn: boolean
  onOpenProblem: (problemUuid: string) => void
  onRequireLogin?: () => void
}

/** 图详情页的「问题」列表，激活时读取当前图的问题并提供发起入口。 */
export function ProblemListTab({
  graphUuid,
  active,
  signedIn,
  onOpenProblem,
  onRequireLogin,
}: ProblemListTabProps) {
  const client = useQueryClient()
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(false)
  const createButtonRef = useRef<HTMLButtonElement>(null)

  const query = useQuery<ProblemPage>({
    queryKey: problemKeys.list(graphUuid, page),
    queryFn: ({ signal }) => readProblems(graphUuid, page, 20, signal),
    enabled: active,
  })

  const createMutation = useMutation({
    mutationFn: (values: ProblemFormValues) => createProblem({ graphUuid, ...values }),
    onSuccess(created: ProblemView) {
      setCreateOpen(false)
      void client.invalidateQueries({ queryKey: ['problems', 'list', graphUuid] })
      onOpenProblem(created.uuid)
    },
  })

  const handleOpenCreate = () => {
    if (!signedIn) {
      onRequireLogin?.()
      return
    }
    setCreateOpen(true)
  }

  return (
    <div className="grid gap-4 pb-10">
      <div className="flex justify-end">
        <button
          ref={createButtonRef}
          type="button"
          className="header-action shrink-0 font-semibold"
          onClick={handleOpenCreate}
        >
          <Plus size={15} />
          发起问题
        </button>
      </div>

      {query.isLoading ? (
        <ListSkeleton rows={4} />
      ) : query.isError ? (
        <div className="empty-state">
          <p>{query.error instanceof Error ? query.error.message : '问题列表读取失败'}</p>
          <button type="button" className="quiet-button" onClick={() => { void query.refetch() }}>重试</button>
        </div>
      ) : !query.data?.items.length ? (
        <div className="rounded-xl border border-dashed border-line bg-surface/60 px-6 py-12 text-center">
          <Target size={24} className="mx-auto text-muted" />
          <p className="mt-3 text-sm font-medium text-ink">这张行动图还没有发起问题</p>
          <p className="mt-1 text-xs leading-5 text-muted">你可以发起一个明确命题与演进规则，邀请大家用本图的行动与表达来回应。</p>
          <button type="button" className="primary-button mt-4" onClick={handleOpenCreate}>
            <Plus size={15} />
            发起第一个问题
          </button>
        </div>
      ) : (
        <div className="grid gap-3">
          <section className="divide-y divide-line/60">
            {query.data.items.map((problem) => (
              <ProblemListRow key={problem.uuid} problem={problem} onOpen={() => onOpenProblem(problem.uuid)} />
            ))}
          </section>

          {(page > 1 || query.data.hasMore) && (
            <div className="flex items-center justify-end gap-2 pt-2">
              {page > 1 && (
                <button type="button" className="quiet-button" onClick={() => setPage((value) => Math.max(1, value - 1))}>
                  上一页
                </button>
              )}
              {query.data.hasMore && (
                <button type="button" className="quiet-button" onClick={() => setPage((value) => value + 1)}>
                  下一页
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {createOpen && (
        <CreateProblemDialog
          returnFocusRef={createButtonRef}
          onClose={() => setCreateOpen(false)}
          onSubmit={async (values) => {
            await createMutation.mutateAsync(values)
          }}
        />
      )}
    </div>
  )
}
