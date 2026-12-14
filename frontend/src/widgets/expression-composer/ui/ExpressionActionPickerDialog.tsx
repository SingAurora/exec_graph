import { Check, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { EXPRESSION_MAX_EVIDENCE_ACTIONS } from '../../../entities/expression/model/limits'
import type { EvidenceActionView } from '../../../entities/expression/model/types'
import { readProfilePersonalActions } from '../../../entities/personal-action/api/personal-actions'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'

type Props = {
  open: boolean
  currentUserUuid: string
  selectedActions: EvidenceActionView[]
  onOpenChange: (open: boolean) => void
  onConfirm: (next: EvidenceActionView[]) => void
}

const PAGE_SIZE = 10

/** 写观点工作台「选择行动依据」弹窗：支持服务端关键词搜索、多选与分页加载。 */
export function ExpressionActionPickerDialog({
  open,
  currentUserUuid,
  selectedActions,
  onOpenChange,
  onConfirm,
}: Props) {
  const [keyword, setKeyword] = useState('')
  const [debouncedKeyword, setDebouncedKeyword] = useState('')
  const [draft, setDraft] = useState<EvidenceActionView[]>(selectedActions)

  useEffect(() => {
    if (!open) return
    setKeyword('')
    setDebouncedKeyword('')
    setDraft(selectedActions)
  }, [open, selectedActions])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => setDebouncedKeyword(keyword.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [keyword, open])

  const query = useInfiniteQuery({
    queryKey: ['personal-actions', 'composer-picker', currentUserUuid, debouncedKeyword] as const,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => readProfilePersonalActions(currentUserUuid, {
      keyword: debouncedKeyword || undefined,
      sort: 'latest',
      page: pageParam,
      pageSize: PAGE_SIZE,
      signal,
    }),
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.page + 1 : undefined),
    enabled: open && Boolean(currentUserUuid),
  })

  const items = query.data?.pages.flatMap((page) => page.items) ?? []
  const selectedIds = new Set(draft.map((a) => a.uuid))
  const atLimit = draft.length >= EXPRESSION_MAX_EVIDENCE_ACTIONS

  const toggleItem = (action: EvidenceActionView) => {
    setDraft((curr) => {
      if (curr.some((item) => item.uuid === action.uuid)) {
        return curr.filter((item) => item.uuid !== action.uuid)
      }
      if (curr.length >= EXPRESSION_MAX_EVIDENCE_ACTIONS) {
        return curr
      }
      return [...curr, action]
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="选择行动依据"
      description={`从个人行动库中搜索并勾选作为观点依据的行动记录（最多 ${EXPRESSION_MAX_EVIDENCE_ACTIONS} 条）。`}
      className="w-[min(calc(100%-32px),640px)]"
    >
      <div className="mt-4 flex min-w-0 flex-col gap-3.5" data-action-picker-dialog>
        {/* 服务端搜索输入框 */}
        <div className="flex items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2 transition-colors focus-within:border-signal">
          <Search size={15} className="shrink-0 text-muted" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索个人行动标题或正文…"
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

        {/* 候选列表区 */}
        <div className="max-h-[min(50vh,380px)] min-h-[200px] overflow-x-hidden overflow-y-auto overscroll-contain pr-1 thin-scroll">
          {query.isPending ? (
            <div className="py-2">
              <ListSkeleton rows={4} compact />
            </div>
          ) : query.isError ? (
            <div className="grid min-h-[180px] place-items-center text-center">
              <div className="grid justify-items-center gap-2">
                <p className="text-xs text-coral">加载行动库失败，请稍后重试</p>
                <button type="button" onClick={() => void query.refetch()} className="quiet-button text-xs">
                  重试
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="grid min-h-[180px] place-items-center text-center text-xs text-muted">
              {debouncedKeyword ? `未找到与「${debouncedKeyword}」相关的行动记录` : '你的行动库暂无记录'}
            </div>
          ) : (
            <div className="flex min-w-0 flex-col gap-2">
              {items.map((act) => {
                const checked = selectedIds.has(act.uuid)
                const disabled = !checked && atLimit
                const summary = getMarkdownSummary(act.markdown)
                return (
                  <button
                    key={act.uuid}
                    type="button"
                    disabled={disabled}
                    title={disabled ? `最多选择 ${EXPRESSION_MAX_EVIDENCE_ACTIONS} 条行动依据` : undefined}
                    data-checked={checked}
                    onClick={() => toggleItem({
                      uuid: act.uuid,
                      title: act.title,
                      markdown: act.markdown,
                      createdAt: act.createdAt,
                    })}
                    className={`flex w-full min-w-0 items-start gap-3 overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${checked ? 'cursor-pointer border-signal/50 bg-signal-soft/45' : disabled ? 'cursor-not-allowed border-line/60 bg-paper/60 opacity-50' : 'cursor-pointer border-line/80 bg-paper hover:border-signal/30'}`}
                  >
                    <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border transition-colors ${checked ? 'border-signal bg-signal text-white' : 'border-line bg-surface'}`}>
                      {checked && <Check size={11} strokeWidth={2.6} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium leading-5 text-ink">
                          {act.title || summary.slice(0, 32) || '行动记录'}
                        </span>
                        <time
                          className="shrink-0 text-[11px] tabular-nums text-muted"
                          dateTime={act.createdAt}
                          title={formatFullPublicationTime(act.createdAt)}
                        >
                          {formatPublicationTime(act.createdAt)}
                        </time>
                      </div>
                      {summary && (
                        <p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-muted">{summary}</p>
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
                  {query.isFetchingNextPage ? '加载中…' : '加载更多行动'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* 底部操作栏 */}
        <div className="flex items-center justify-between gap-3 border-t border-line pt-3.5">
          <span className="text-xs tabular-nums text-muted">
            已选 {draft.length} / {EXPRESSION_MAX_EVIDENCE_ACTIONS} 条行动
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
