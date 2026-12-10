import { Footprints, Link2, Sparkles, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { expressionKeys, readGraphCitationNetwork } from '../../../entities/expression/api/expressions'
import type { ExpressionCitationStance, ExpressionCitationView, ExpressionView } from '../../../entities/expression/model/types'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'

type Props = {
  open: boolean
  graphUuid: string
  graphTitle: string
  onClose: () => void
  onOpenExpression: (expressionUuid: string) => void
  onWriteExpression?: () => void
}

const CARD_W = 240
const CARD_H = 112
const COL_GAP = 100
const ROW_GAP = 28
const PAD_X = 40
const PAD_Y = 40

const stanceColor: Record<ExpressionCitationStance, { stroke: string; label: string; badge: string }> = {
  adopt: { stroke: '#10b981', label: '认可', badge: 'text-emerald-600 bg-emerald-500/10 border-emerald-500/30' },
  doubt: { stroke: '#f59e0b', label: '质疑', badge: 'text-amber-600 bg-amber-500/10 border-amber-500/30' },
  reject: { stroke: '#f43f5e', label: '反对', badge: 'text-rose-600 bg-rose-500/10 border-rose-500/30' },
}

/** 按同图引文有向无环图计算层级列布局：被引用的基础表达居左，引用它们的后续表达向右展开。 */
function layoutCitationGraph(expressions: ExpressionView[], citations: ExpressionCitationView[]) {
  const depth = new Map<string, number>()
  const parents = new Map<string, string[]>()
  for (const expr of expressions) {
    depth.set(expr.uuid, 0)
    parents.set(expr.uuid, [])
  }
  for (const cite of citations) {
    if (parents.has(cite.targetExpressionUuid) && depth.has(cite.sourceExpressionUuid)) {
      parents.get(cite.targetExpressionUuid)!.push(cite.sourceExpressionUuid)
    }
  }
  // 多次松弛计算最长依赖深度，天然避免环死循环
  for (let pass = 0; pass < expressions.length; pass++) {
    let changed = false
    for (const expr of expressions) {
      let maxParent = -1
      for (const p of parents.get(expr.uuid) ?? []) {
        const pd = depth.get(p) ?? 0
        if (pd > maxParent) maxParent = pd
      }
      const next = maxParent + 1
      if (next > (depth.get(expr.uuid) ?? 0)) {
        depth.set(expr.uuid, next)
        changed = true
      }
    }
    if (!changed) break
  }

  const columns = new Map<number, ExpressionView[]>()
  for (const expr of expressions) {
    const col = depth.get(expr.uuid) ?? 0
    const list = columns.get(col) ?? []
    list.push(expr)
    columns.set(col, list)
  }

  const positions = new Map<string, { x: number; y: number }>()
  let maxX = PAD_X * 2 + CARD_W
  let maxY = PAD_Y * 2 + CARD_H
  for (const [col, list] of [...columns.entries()].sort((a, b) => a[0] - b[0])) {
    list.forEach((expr, rowIdx) => {
      const x = PAD_X + col * (CARD_W + COL_GAP)
      const y = PAD_Y + rowIdx * (CARD_H + ROW_GAP)
      positions.set(expr.uuid, { x, y })
      if (x + CARD_W + PAD_X > maxX) maxX = x + CARD_W + PAD_X
      if (y + CARD_H + PAD_Y > maxY) maxY = y + CARD_H + PAD_Y
    })
  }
  return { positions, width: maxX, height: maxY }
}

/** 图详情「探索」悬浮引文画布：节点为本图表达，有向边为他人引用与立场，点击可直达表达详情。 */
export function CitationNetworkModal({
  open,
  graphUuid,
  graphTitle,
  onClose,
  onOpenExpression,
  onWriteExpression,
}: Props) {
  const [selectedEdge, setSelectedEdge] = useState<ExpressionCitationView | null>(null)
  const network = useQuery({
    queryKey: expressionKeys.graphNetwork(graphUuid),
    queryFn: ({ signal }) => readGraphCitationNetwork(graphUuid, signal),
    enabled: open && Boolean(graphUuid),
  })

  const expressions = useMemo(() => network.data?.expressions ?? [], [network.data?.expressions])
  const citations = useMemo(() => network.data?.citations ?? [], [network.data?.citations])
  const layout = useMemo(() => layoutCitationGraph(expressions, citations), [expressions, citations])

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <DialogPrimitive.Content className="fixed inset-4 z-50 flex flex-col overflow-hidden rounded-xl border border-line bg-paper text-ink shadow-app outline-none sm:inset-6">
          <DialogPrimitive.Title className="sr-only">{graphTitle}引文探索画布</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">浏览本图内所有表达之间的他人引用关系和立场。</DialogPrimitive.Description>
          <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3">
            <div className="flex items-center gap-3">
              <strong className="text-sm font-semibold text-ink">{graphTitle} · 引文关系网络</strong>
              <span className="text-xs text-muted">{expressions.length} 篇表达 · {citations.length} 条引文</span>
              <div className="hidden items-center gap-2 text-[11px] text-muted sm:inline-flex">
                <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-emerald-500" />认可</span>
                <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-amber-500" />质疑</span>
                <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-rose-500" />反对</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {onWriteExpression && (
                <button
                  type="button"
                  onClick={() => { onClose(); onWriteExpression() }}
                  className="inline-flex items-center gap-1 rounded-full bg-signal px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
                >
                  <Sparkles size={13} />
                  写表达
                </button>
              )}
              <DialogPrimitive.Close asChild>
                <button
                  type="button"
                  title="关闭探索画布"
                  className="grid size-8 place-items-center rounded-md border-0 bg-transparent text-muted hover:bg-soft hover:text-ink"
                >
                  <X size={18} />
                </button>
              </DialogPrimitive.Close>
            </div>
          </header>

          <div className="relative min-h-0 flex-1 overflow-auto bg-paper">
            {network.isLoading ? (
              <div className="p-6"><ListSkeleton rows={4} /></div>
            ) : expressions.length === 0 ? (
              <div className="grid h-full place-items-center p-6">
                <EmptyState title="这张图还没有发布表达" description="发布第一篇表达后，他人引用关系将在这里自动连成引文网络。" />
              </div>
            ) : (
              <div className="relative" style={{ width: `${layout.width}px`, height: `${layout.height}px` }}>
                <svg className="pointer-events-none absolute inset-0" width={layout.width} height={layout.height}>
                  <defs>
                    {(['adopt', 'doubt', 'reject'] as ExpressionCitationStance[]).map((st) => (
                      <marker
                        key={st}
                        id={`cite-arrow-${st}`}
                        markerWidth="8"
                        markerHeight="8"
                        refX="7"
                        refY="4"
                        orient="auto"
                      >
                        <path d="M0,1 L7,4 L0,7 Z" fill={stanceColor[st].stroke} />
                      </marker>
                    ))}
                  </defs>
                  {citations.map((cite) => {
                    const from = layout.positions.get(cite.sourceExpressionUuid)
                    const to = layout.positions.get(cite.targetExpressionUuid)
                    if (!from || !to) return null
                    const x1 = from.x + CARD_W
                    const y1 = from.y + CARD_H / 2
                    const x2 = to.x
                    const y2 = to.y + CARD_H / 2
                    const cx = (x1 + x2) / 2
                    const d = `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`
                    const style = stanceColor[cite.stance] ?? stanceColor.adopt
                    const activeEdge = selectedEdge?.uuid === cite.uuid
                    return (
                      <g key={cite.uuid} className="pointer-events-auto cursor-pointer" onClick={() => setSelectedEdge(cite)}>
                        <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                        <path
                          d={d}
                          fill="none"
                          stroke={style.stroke}
                          strokeWidth={activeEdge ? 3 : 2}
                          strokeOpacity={activeEdge ? 1 : 0.72}
                          markerEnd={`url(#cite-arrow-${cite.stance})`}
                        />
                      </g>
                    )
                  })}
                </svg>

                {expressions.map((expr) => {
                  const pos = layout.positions.get(expr.uuid)
                  if (!pos) return null
                  return (
                    <button
                      key={expr.uuid}
                      type="button"
                      onClick={() => onOpenExpression(expr.uuid)}
                      style={{ left: `${pos.x}px`, top: `${pos.y}px`, width: `${CARD_W}px`, height: `${CARD_H}px` }}
                      className="group absolute flex flex-col justify-between rounded-xl border border-line bg-surface p-3.5 text-left shadow-sm transition hover:border-signal hover:shadow-md"
                    >
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-xs font-semibold leading-5 text-ink group-hover:text-signal">
                          {expr.title || expr.markdown.slice(0, 48)}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                        <span className="truncate">{expr.author?.name || expr.authorUuid}</span>
                        <span className="inline-flex shrink-0 items-center gap-2 tabular-nums">
                          <span className="inline-flex items-center gap-0.5" title={`${expr.citationCount} 次被引用`}>
                            <Link2 size={11} />
                            {expr.citationCount}
                          </span>
                          <span className="inline-flex items-center gap-0.5" title={`${expr.evidenceCount} 条个人行动依据`}>
                            <Footprints size={11} />
                            {expr.evidenceCount}
                          </span>
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}

            {selectedEdge && (
              <div className="fixed bottom-8 right-8 z-10 w-[min(360px,calc(100vw-64px))] rounded-xl border border-line bg-surface p-4 shadow-app">
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${(stanceColor[selectedEdge.stance] ?? stanceColor.adopt).badge}`}>
                    {(stanceColor[selectedEdge.stance] ?? stanceColor.adopt).label}
                  </span>
                  <button type="button" title="关闭引用说明" onClick={() => setSelectedEdge(null)} className="text-xs text-muted hover:text-ink">
                    关闭
                  </button>
                </div>
                <p className="mt-2 text-xs text-muted">
                  <strong className="text-ink">{selectedEdge.targetAuthor?.name}</strong> 引用了 <strong className="text-ink">{selectedEdge.sourceAuthor?.name}</strong> 的表达
                </p>
                {selectedEdge.opinion && <p className="mt-1.5 text-xs leading-5 text-ink">「{selectedEdge.opinion}」</p>}
                <div className="mt-2.5 flex items-center gap-3 text-xs">
                  <button type="button" onClick={() => onOpenExpression(selectedEdge.sourceExpressionUuid)} className="text-signal hover:underline">
                    查看被引用表达
                  </button>
                  <button type="button" onClick={() => onOpenExpression(selectedEdge.targetExpressionUuid)} className="text-signal hover:underline">
                    查看引用方表达
                  </button>
                </div>
              </div>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
