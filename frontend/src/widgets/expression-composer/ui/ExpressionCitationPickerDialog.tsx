import { Check, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { readGraphExpressions } from '../../../entities/expression/api/expressions'
import { SELF_CITATION_FIXED_OPINION } from '../../../entities/expression/model/limits'
import type { CitationInput, ExpressionView } from '../../../entities/expression/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { Avatar } from '../../../shared/ui/Avatar'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'

export type SelectedCitationItem = CitationInput & {
  sourceTitle: string
  sourceSummary: string
  sourceMarkdown?: string
  sourceAuthorName: string
  isSelf: boolean
}

type Props = {
  open: boolean
  graphUuid: string
  currentUserUuid: string
  excludeExpressionUuid?: string
  selectedCitations: SelectedCitationItem[]
  onOpenChange: (open: boolean) => void
  onConfirm: (next: SelectedCitationItem[]) => void
}

const PAGE_SIZE = 10

/** 写观点工作台「选择引用观点」弹窗：支持服务端关键词搜索本引文图他人观点、多选与分页加载。 */
export function ExpressionCitationPickerDialog({
  open,
  graphUuid,
  currentUserUuid,
  excludeExpressionUuid,
  selectedCitations,
  onOpenChange,
  onConfirm,
}: Props) {
  const [keyword, setKeyword] = useState('')
  const [debouncedKeyword, setDebouncedKeyword] = useState('')
  const [draft, setDraft] = useState<SelectedCitationItem[]>(selectedCitations)

  useEffect(() => {
    if (!open) return
    setKeyword('')
    setDebouncedKeyword('')
    setDraft(selectedCitations)
  }, [open, selectedCitations])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => setDebouncedKeyword(keyword.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [keyword, open])

  const query = useInfiniteQuery({
    queryKey: ['expressions', 'composer-picker', graphUuid, debouncedKeyword] as const,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => readGraphExpressions(graphUuid, {
      keyword: debouncedKeyword || undefined,
      sort: 'citations',
      page: pageParam,
      pageSize: PAGE_SIZE,
      signal,
    }),
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.page + 1 : undefined),
    enabled: open && Boolean(graphUuid),
  })

  // 允许引用本人及他人的既有观点，仅排除当前正在编辑的观点自身。
  const items = (query.data?.pages.flatMap((page) => page.items) ?? []).filter(
    (expr) => expr.uuid !== excludeExpressionUuid,
  )
  const selectedIds = new Set(draft.map((c) => c.sourceExpressionUuid))

  const toggleItem = (expr: ExpressionView) => {
    setDraft((curr) => {
      if (curr.some((item) => item.sourceExpressionUuid === expr.uuid)) {
        return curr.filter((item) => item.sourceExpressionUuid !== expr.uuid)
      }
      const existing = selectedCitations.find((item) => item.sourceExpressionUuid === expr.uuid)
      if (existing) return [...curr, existing]
      const summary = getMarkdownSummary(expr.markdown)
      const isSelf = expr.authorUuid === currentUserUuid
      return [
        ...curr,
        {
          sourceExpressionUuid: expr.uuid,
          stance: isSelf ? 'adopt' : undefined,
          opinion: isSelf ? SELF_CITATION_FIXED_OPINION : '',
          sourceTitle: expr.title || summary.slice(0, 32) || '观点',
          sourceSummary: summary,
          sourceMarkdown: expr.markdown,
          sourceAuthorName: expr.author?.name || expr.authorUuid,
          isSelf,
        },
      ]
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="选择引用观点"
      description="从当前引文图的观点中搜索并勾选需要引用的观点。"
      className="w-[min(calc(100%-32px),640px)]"
    >
      <div className="mt-4 flex min-w-0 flex-col gap-3.5" data-citation-picker-dialog>
        <div className="flex items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2 transition-colors focus-within:border-signal">
          <Search size={15} className="shrink-0 text-muted" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索本引文图观点标题或正文…"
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
                <p className="text-xs text-coral">加载引文图观点失败，请稍后重试</p>
                <button type="button" onClick={() => void query.refetch()} className="quiet-button text-xs">
                  重试
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="grid min-h-[180px] place-items-center text-center text-xs text-muted">
              {debouncedKeyword ? `未找到与「${debouncedKeyword}」相关的观点` : '当前引文图暂无可供引用的观点'}
            </div>
          ) : (
            <div className="flex min-w-0 flex-col gap-2">
              {items.map((expr) => {
                const checked = selectedIds.has(expr.uuid)
                const isSelf = expr.authorUuid === currentUserUuid
                const authorName = expr.author?.name?.trim() || expr.authorUuid
                const summary = getMarkdownSummary(expr.markdown)
                return (
                  <button
                    key={expr.uuid}
                    type="button"
                    data-checked={checked}
                    onClick={() => toggleItem(expr)}
                    className={`flex w-full min-w-0 cursor-pointer items-start gap-3 overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${checked ? 'border-signal/50 bg-signal-soft/45' : 'border-line/80 bg-paper hover:border-signal/30'}`}
                  >
                    <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border transition-colors ${checked ? 'border-signal bg-signal text-white' : 'border-line bg-surface'}`}>
                      {checked && <Check size={11} strokeWidth={2.6} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <Avatar
                            profile={{ name: authorName, avatar: expr.author?.avatar ?? '' }}
                            size="tiny"
                            shape="circle"
                          />
                          <span className="min-w-0 truncate text-xs font-medium text-copy">
                            {authorName}
                          </span>
                          {isSelf && (
                            <span className="shrink-0 rounded bg-soft px-1.5 py-0.5 text-[10px] font-medium text-signal">本人</span>
                          )}
                        </div>
                        <time
                          className="shrink-0 text-[11px] tabular-nums text-muted"
                          dateTime={expr.createdAt}
                          title={formatFullPublicationTime(expr.createdAt)}
                        >
                          {formatPublicationTime(expr.createdAt)}
                        </time>
                      </div>
                      <p className="mt-1.5 truncate text-sm font-medium leading-5 text-ink">
                        {expr.title || summary.slice(0, 32) || '观点'}
                      </p>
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
                  {query.isFetchingNextPage ? '加载中…' : '加载更多观点'}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line pt-3.5">
          <span className="text-xs tabular-nums text-muted">已选 {draft.length} 条观点</span>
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
