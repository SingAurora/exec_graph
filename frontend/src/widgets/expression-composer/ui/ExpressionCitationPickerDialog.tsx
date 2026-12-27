import { useEffect, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { readGraphExpressions } from '../../../entities/expression/api/expressions'
import { EXPRESSION_MAX_CITATIONS, SELF_CITATION_FIXED_OPINION } from '../../../entities/expression/model/limits'
import type { CitationInput, ExpressionView } from '../../../entities/expression/model/types'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { SearchInput } from '../../../shared/ui/SearchInput'
import { CitationPickerRow } from './CitationPickerRow'

export type SelectedCitationItem = CitationInput & {
  sourceTitle: string
  sourceSummary: string
  sourceMarkdown?: string
  sourceAuthorName: string
  sourceGraphUuid?: string
  sourceGraphTitle?: string
  isSelf: boolean
}

type SearchScope = 'graph' | 'all'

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

/** 写观点工作台「选择引用观点」弹窗：支持本图/跨图范围切换、关键词搜索与多选分页。 */
export function ExpressionCitationPickerDialog({
  open,
  graphUuid,
  currentUserUuid,
  excludeExpressionUuid,
  selectedCitations,
  onOpenChange,
  onConfirm,
}: Props) {
  const [scope, setScope] = useState<SearchScope>('graph')
  const [rawInput, setRawInput] = useState('')
  const [debouncedKeyword, setDebouncedKeyword] = useState('')
  const [draft, setDraft] = useState<SelectedCitationItem[]>(selectedCitations)

  useEffect(() => {
    if (!open) return
    setScope('graph')
    setRawInput('')
    setDebouncedKeyword('')
    setDraft(selectedCitations)
  }, [open, selectedCitations])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(rawInput.trim())
    }, 220)
    return () => window.clearTimeout(timer)
  }, [open, rawInput])

  const activeGraphUuid = scope === 'graph' ? graphUuid : ''
  const query = useInfiniteQuery({
    queryKey: [
      'expressions',
      'composer-picker',
      scope,
      activeGraphUuid,
      debouncedKeyword,
    ] as const,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => readGraphExpressions(activeGraphUuid, {
      keyword: debouncedKeyword || undefined,
      sort: 'citations',
      page: pageParam,
      pageSize: PAGE_SIZE,
      signal,
    }),
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.page + 1 : undefined),
    enabled: open && (scope === 'all' || Boolean(graphUuid)),
  })

  const items = (query.data?.pages.flatMap((page) => page.items) ?? []).filter(
    (expr) => expr.uuid !== excludeExpressionUuid,
  )
  const selectedIds = new Set(draft.map((c) => c.sourceExpressionUuid))
  const atLimit = draft.length >= EXPRESSION_MAX_CITATIONS

  const toggleItem = (expr: ExpressionView) => {
    setDraft((curr) => {
      if (curr.some((item) => item.sourceExpressionUuid === expr.uuid)) {
        return curr.filter((item) => item.sourceExpressionUuid !== expr.uuid)
      }
      if (curr.length >= EXPRESSION_MAX_CITATIONS) {
        return curr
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
          sourceGraphUuid: expr.graphUuid,
          sourceGraphTitle: expr.graphTitle,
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
      description={`可搜索并引用本引文图或其他引文图的观点（最多 ${EXPRESSION_MAX_CITATIONS} 条）。`}
      className="w-[min(calc(100%-32px),640px)]"
    >
      <div className="mt-4 flex min-w-0 flex-col gap-3.5" data-citation-picker-dialog>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-line/80 bg-soft/60 p-0.5" data-citation-scope-switch>
            <button
              type="button"
              data-scope="graph"
              data-active={scope === 'graph' ? 'true' : 'false'}
              onClick={() => setScope('graph')}
              className={`cursor-pointer rounded-md border-0 px-3 py-1 text-xs font-medium transition ${scope === 'graph' ? 'bg-surface text-ink shadow-xs' : 'bg-transparent text-muted hover:text-ink'}`}
            >
              本引文图
            </button>
            <button
              type="button"
              data-scope="all"
              data-active={scope === 'all' ? 'true' : 'false'}
              onClick={() => setScope('all')}
              className={`cursor-pointer rounded-md border-0 px-3 py-1 text-xs font-medium transition ${scope === 'all' ? 'bg-surface text-ink shadow-xs' : 'bg-transparent text-muted hover:text-ink'}`}
            >
              全部引文图
            </button>
          </div>
          <span className="text-[11px] text-muted">
            {scope === 'graph' ? '仅显示当前引文图观点' : '跨图检索全站未删除引文图'}
          </span>
        </div>

        <SearchInput
          label="观点"
          placeholder="搜索观点标题、正文或编号"
          value={rawInput}
          onChange={setRawInput}
          onSubmit={() => setDebouncedKeyword(rawInput.trim())}
          onClear={() => {
            setRawInput('')
            setDebouncedKeyword('')
          }}
        />

        <div className="max-h-[min(50vh,380px)] min-h-[200px] overflow-x-hidden overflow-y-auto overscroll-contain pr-1 thin-scroll">
          {query.isPending ? (
            <div className="py-2">
              <ListSkeleton rows={4} compact />
            </div>
          ) : query.isError ? (
            <div className="grid min-h-[180px] place-items-center text-center">
              <div className="grid justify-items-center gap-2">
                <p className="text-xs text-coral">加载观点列表失败，请稍后重试</p>
                <button type="button" onClick={() => void query.refetch()} className="quiet-button text-xs">
                  重试
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="grid min-h-[180px] place-items-center text-center">
              <div className="grid justify-items-center gap-2.5 text-xs text-muted">
                <p>
                  {debouncedKeyword
                    ? `未找到与「${debouncedKeyword}」相关的观点`
                    : scope === 'graph'
                      ? '当前引文图暂无可供引用的观点'
                      : '暂无可供引用的观点'}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex min-w-0 flex-col gap-2">
              {items.map((expr) => {
                const checked = selectedIds.has(expr.uuid)
                return (
                  <CitationPickerRow
                    key={expr.uuid}
                    expression={expr}
                    checked={checked}
                    disabled={!checked && atLimit}
                    isSelf={expr.authorUuid === currentUserUuid}
                    isCrossGraph={Boolean(expr.graphUuid && expr.graphUuid !== graphUuid)}
                    onToggle={toggleItem}
                  />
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
          <span className="text-xs tabular-nums text-muted">
            已选 {draft.length} / {EXPRESSION_MAX_CITATIONS} 条观点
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
