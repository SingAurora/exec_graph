import { Check, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { readProblems } from '../../../entities/problem/api/problems'
import type { ProblemKind, ProblemView } from '../../../entities/problem/model/types'
import { ProblemKindBadge } from '../../../entities/problem/ui/ProblemKindBadge'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'

export type SelectedProblemItem = {
  uuid: string
  kind?: ProblemKind
  title: string
  ruleText: string
}

type Props = {
  open: boolean
  graphUuid: string
  selectedProblem: SelectedProblemItem | null
  onOpenChange: (open: boolean) => void
  onConfirm: (next: SelectedProblemItem | null) => void
}

const PAGE_SIZE = 10

/** 写观点工作台「选择关联问题」单选弹窗：最多选择 1 个本引文图问题，支持服务端搜索与分页。 */
export function ExpressionProblemPickerDialog({
  open,
  graphUuid,
  selectedProblem,
  onOpenChange,
  onConfirm,
}: Props) {
  const [keyword, setKeyword] = useState('')
  const [debouncedKeyword, setDebouncedKeyword] = useState('')
  const [draft, setDraft] = useState<SelectedProblemItem | null>(selectedProblem)

  useEffect(() => {
    if (!open) return
    setKeyword('')
    setDebouncedKeyword('')
    setDraft(selectedProblem)
  }, [open, selectedProblem])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => setDebouncedKeyword(keyword.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [keyword, open])

  const query = useInfiniteQuery({
    queryKey: ['problems', 'composer-picker', graphUuid, debouncedKeyword] as const,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => readProblems(
      graphUuid,
      pageParam,
      PAGE_SIZE,
      signal,
      debouncedKeyword || undefined,
      'answers',
    ),
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.page + 1 : undefined),
    enabled: open && Boolean(graphUuid),
  })

  const items = query.data?.pages.flatMap((page) => page.items) ?? []

  const toggleItem = (prob: ProblemView) => {
    setDraft((curr) => {
      if (curr?.uuid === prob.uuid) return null
      return {
        uuid: prob.uuid,
        kind: prob.kind,
        title: prob.title,
        ruleText: prob.ruleText,
      }
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="选择关联问题"
      description="从当前引文图的问题中搜索并选择一个需要回应的问题（最多选 1 个）。"
      className="w-[min(calc(100%-32px),640px)]"
    >
      <div className="mt-4 flex min-w-0 flex-col gap-3.5" data-problem-picker-dialog>
        <div className="flex items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2 transition-colors focus-within:border-signal">
          <Search size={15} className="shrink-0 text-muted" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索本引文图问题标题或规则…"
            className="min-w-0 flex-1 border-0 bg-transparent text-sm text-ink outline-none"
          />
          {keyword && (
            <button
              type="button"
              title="清空搜索"
              onClick={() => {
                setKeyword('')
                setDebouncedKeyword('')
              }}
              className="grid size-5 shrink-0 cursor-pointer place-items-center rounded border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="max-h-[min(50vh,380px)] min-h-[200px] overflow-x-hidden overflow-y-auto overscroll-contain pr-1 thin-scroll">
          {query.isPending ? (
            <div className="py-2">
              <ListSkeleton rows={4} compact />
            </div>
          ) : query.isError ? (
            <div className="grid min-h-[180px] place-items-center text-center">
              <div className="grid justify-items-center gap-2">
                <p className="text-xs text-coral">加载问题列表失败，请稍后重试</p>
                <button type="button" onClick={() => void query.refetch()} className="quiet-button text-xs">
                  重试
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="grid min-h-[180px] place-items-center text-center text-xs text-muted">
              {debouncedKeyword ? `未找到与「${debouncedKeyword}」相关的问题` : '当前引文图暂无可关联的问题'}
            </div>
          ) : (
            <div className="flex min-w-0 flex-col gap-2">
              {items.map((prob) => {
                const checked = draft?.uuid === prob.uuid
                const ruleSummary = getMarkdownSummary(prob.ruleText)
                return (
                  <button
                    key={prob.uuid}
                    type="button"
                    data-checked={checked}
                    onClick={() => toggleItem(prob)}
                    className={`flex w-full min-w-0 cursor-pointer items-start gap-3 overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${checked ? 'border-signal/50 bg-signal-soft/45' : 'border-line/80 bg-paper hover:border-signal/30'}`}
                  >
                    <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border transition-colors ${checked ? 'border-signal bg-signal text-white' : 'border-line bg-surface'}`}>
                      {checked && <Check size={10} strokeWidth={2.8} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium leading-5 text-ink">
                          {prob.title}
                        </span>
                        <div className="flex shrink-0 items-center gap-2">
                          <ProblemKindBadge kind={prob.kind} />
                          <span className="text-[11px] tabular-nums text-muted">
                            {prob.answerCount} 个回答
                          </span>
                        </div>
                      </div>
                      {ruleSummary && (
                        <p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-muted">
                          规则：{ruleSummary}
                        </p>
                      )}
                    </div>
                  </button>
                )
              })}

              {query.hasNextPage && (
                <button
                  type="button"
                  disabled={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                  className="quiet-button mt-1 w-full justify-center text-xs"
                >
                  {query.isFetchingNextPage ? '加载中…' : '加载更多问题'}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line pt-3.5">
          <span className="text-xs tabular-nums text-muted">
            {draft ? '已选 1 / 1 个问题（选中后需满足规则才可发布）' : '未选择问题（最多选 1 个）'}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => onOpenChange(false)} className="quiet-button text-xs">
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirm(draft)
                onOpenChange(false)
              }}
              className="primary-button text-xs"
            >
              确认选择
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
