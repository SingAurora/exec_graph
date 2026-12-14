import { useEffect, useMemo, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import {
  expressionKeys,
  readGraphExpressions,
  readUserExpressionTags,
} from '../../../entities/expression/api/expressions'
import { EXPRESSION_MAX_CITATIONS, SELF_CITATION_FIXED_OPINION } from '../../../entities/expression/model/limits'
import type { CitationInput, ExpressionView } from '../../../entities/expression/model/types'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { parseExpressionSearchInput } from '../../../entities/expression/lib/tag-search'
import { ExpressionTagSearchInput } from '../../../entities/expression/ui/ExpressionTagSearchInput'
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

/** 写观点工作台「选择引用观点」弹窗：支持本图/跨图范围切换、`#标签` 搜索下拉与多选分页。 */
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
  const [activeTag, setActiveTag] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState({ keyword: '', exactTag: '', tagPrefix: '' })
  const [draft, setDraft] = useState<SelectedCitationItem[]>(selectedCitations)

  const parsed = useMemo(() => parseExpressionSearchInput(rawInput, activeTag), [rawInput, activeTag])

  useEffect(() => {
    if (!open) return
    setScope('graph')
    setRawInput('')
    setActiveTag('')
    setDebouncedQuery({ keyword: '', exactTag: '', tagPrefix: '' })
    setDraft(selectedCitations)
  }, [open, selectedCitations])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      setDebouncedQuery({
        keyword: parsed.keyword,
        exactTag: parsed.exactTag,
        tagPrefix: parsed.tagPrefix,
      })
    }, 220)
    return () => window.clearTimeout(timer)
  }, [open, parsed.keyword, parsed.exactTag, parsed.tagPrefix])

  const graphTagsQuery = useQuery({
    queryKey: expressionKeys.userTags(graphUuid),
    queryFn: ({ signal }) => readUserExpressionTags(graphUuid, signal),
    enabled: open && Boolean(graphUuid) && Boolean(currentUserUuid),
  })
  const globalTagsQuery = useQuery({
    queryKey: expressionKeys.userTags(''),
    queryFn: ({ signal }) => readUserExpressionTags('', signal),
    enabled: open && Boolean(currentUserUuid),
  })

  const graphUserTags = graphTagsQuery.data?.items ?? []
  const globalUserTags = globalTagsQuery.data?.items ?? []
  const activeScopeTags = scope === 'graph' ? graphUserTags : globalUserTags
  const hasOtherScopeTags = scope === 'graph' && globalUserTags.length > graphUserTags.length

  const activeGraphUuid = scope === 'graph' ? graphUuid : ''
  const query = useInfiniteQuery({
    queryKey: [
      'expressions',
      'composer-picker',
      scope,
      activeGraphUuid,
      debouncedQuery.keyword,
      debouncedQuery.exactTag,
      debouncedQuery.tagPrefix,
    ] as const,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => readGraphExpressions(activeGraphUuid, {
      keyword: debouncedQuery.keyword || undefined,
      tag: debouncedQuery.exactTag || undefined,
      tagPrefix: debouncedQuery.tagPrefix || undefined,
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

  const tagFilterText = debouncedQuery.exactTag || debouncedQuery.tagPrefix
  const globalMatchesTag = Boolean(
    scope === 'graph'
    && tagFilterText
    && globalUserTags.some((item) => (
      debouncedQuery.exactTag
        ? item.tag === debouncedQuery.exactTag
        : item.tag.toLowerCase().includes(debouncedQuery.tagPrefix.toLowerCase())
    )),
  )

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
      description={`可搜索并引用本引文图或其他引文图的观点（最多 ${EXPRESSION_MAX_CITATIONS} 条），输入 # 可按私有标签筛选。`}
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

        <ExpressionTagSearchInput
          rawInput={rawInput}
          activeTag={activeTag}
          parsed={parsed}
          tags={activeScopeTags}
          hasOtherScopeTags={hasOtherScopeTags}
          canUseTags={Boolean(currentUserUuid)}
          onRawInputChange={setRawInput}
          onSelectTag={(tag, remainingKeyword) => {
            setActiveTag(tag)
            setRawInput(remainingKeyword ?? '')
          }}
          onClearTag={() => setActiveTag('')}
          onClearAll={() => {
            setActiveTag('')
            setRawInput('')
            setDebouncedQuery({ keyword: '', exactTag: '', tagPrefix: '' })
          }}
          onSwitchToAllGraphs={scope === 'graph' ? () => setScope('all') : undefined}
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
                  {debouncedQuery.exactTag
                    ? `${scope === 'graph' ? '本引文图' : '全部引文图'}中标签「#${debouncedQuery.exactTag}」下暂无匹配观点`
                    : debouncedQuery.tagPrefix
                      ? `${scope === 'graph' ? '本引文图' : '全部引文图'}中未找到标签包含「#${debouncedQuery.tagPrefix}」的观点`
                      : debouncedQuery.keyword
                        ? `未找到与「${debouncedQuery.keyword}」相关的观点`
                        : scope === 'graph'
                          ? '当前引文图暂无可供引用的观点'
                          : '暂无可供引用的观点'}
                </p>
                {globalMatchesTag && (
                  <button
                    type="button"
                    data-switch-all-graphs
                    onClick={() => setScope('all')}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-signal/35 bg-signal-soft/60 px-2.5 py-1 text-xs font-medium text-signal transition hover:bg-signal-soft"
                  >
                    其他引文图有该标签的观点，切换到「全部引文图」
                  </button>
                )}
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
