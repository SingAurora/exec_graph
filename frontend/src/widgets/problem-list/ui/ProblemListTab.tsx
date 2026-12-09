import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MessageSquare, Plus, Target, Trophy } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  createProblem,
  problemKeys,
  readProblems,
} from '../../../entities/problem/api/problems'
import {
  PROBLEM_CITATION_RULE_LABELS,
  type ProblemPage,
  type ProblemView,
} from '../../../entities/problem/model/types'
import { CreateProblemDialog, type ProblemFormValues } from '../../../features/problem/ui/CreateProblemDialog'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { Avatar } from '../../../shared/ui/Avatar'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'

type ProblemListTabProps = {
  graphUuid: string
  active: boolean
  signedIn: boolean
  onOpenProblem: (problemUuid: string) => void
  onRequireLogin?: () => void
}

/** 图详情页下的「问题」列表 Tab：仅在激活时请求，展示当前图下的攻关命题、最佳预览与发起入口。 */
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs leading-5 text-muted">
          围绕具体问题设定回应与评优规则，AI 会结合行动与表达进行可追溯评审并推进最佳代数。
        </p>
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
          <p className="mt-1 text-xs leading-5 text-muted">你可以发起一个明确命题与演进规则，第 1 条合规回答将成为第 1 代最佳。</p>
          <button type="button" className="primary-button mt-4" onClick={handleOpenCreate}>
            <Plus size={15} />
            发起第一个问题
          </button>
        </div>
      ) : (
        <div className="grid gap-3">
          {query.data.items.map((problem) => {
            const best = problem.bestAnswer
            const bestPreview = best
              ? (best.expressionTitle || getMarkdownSummary(best.expressionSnapshot) || `节点 ${best.nodeCode}`)
              : ''
            return (
              <article
                key={problem.uuid}
                className="rounded-xl border border-line bg-surface p-5 transition hover:border-signal/45"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <button
                    type="button"
                    className="min-w-0 flex-1 border-0 bg-transparent p-0 text-left"
                    onClick={() => onOpenProblem(problem.uuid)}
                  >
                    <h3 className="text-base font-semibold leading-6 text-ink transition hover:text-signal">
                      {problem.title}
                    </h3>
                  </button>
                  <span className="shrink-0 rounded-full bg-soft px-2.5 py-0.5 text-xs font-medium text-copy">
                    {PROBLEM_CITATION_RULE_LABELS[problem.citationRule]}
                  </span>
                </div>

                {problem.ruleText && (
                  <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted">{problem.ruleText}</p>
                )}

                {best ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-line/80 bg-paper px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded bg-signal-soft px-2 py-0.5 font-medium text-signal">
                      <Trophy size={12} />
                      第 {problem.bestGeneration} 代最佳
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-ink">
                      <Avatar
                        profile={best.author}
                        label={(best.author?.name ?? best.authorUuid).slice(0, 1)}
                        size="small"
                      />
                      <span>{best.author?.name ?? best.authorUuid}</span>
                    </span>
                    <span className="text-muted">节点 {best.nodeCode}</span>
                    <span className="min-w-0 flex-1 truncate text-copy">{bestPreview}</span>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-muted">暂无回答，首位合规回答将成为第 1 代最佳。</p>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
                  <div className="flex items-center gap-4">
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare size={13} />
                      {problem.answerCount} 条有效回答
                    </span>
                    <time
                      dateTime={problem.lastActivityAt}
                      title={formatFullPublicationTime(problem.lastActivityAt)}
                    >
                      最近演进 {formatPublicationTime(problem.lastActivityAt)}
                    </time>
                  </div>
                  <button
                    type="button"
                    className="text-button text-xs font-medium"
                    onClick={() => onOpenProblem(problem.uuid)}
                  >
                    查看详情与评审链路 →
                  </button>
                </div>
              </article>
            )
          })}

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
