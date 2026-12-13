import { GitBranch, LocateFixed, Minus, Plus, Scan, Target, X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ActionNode } from '../../../entities/expression/model/node-types'
import type { ProblemGraphHighlight } from '../lib/problemHighlight'
import { GRAPH_ZOOM } from '../lib/viewport'

type ActionGraphToolbarProps = {
  highlightTip?: ActionNode
  problemHighlight: ProblemGraphHighlight | null
  problemAnswerCount: number
  problemFocusId?: string
  actionCount: number
  referenceCount: number
  zoom: number
  extraControls?: ReactNode
  onFocusHighlightTip: (id: string) => void
  onLocateNode: (id?: string) => void
  onClearHighlight: () => void
  onChangeZoom: (delta: 1 | -1) => void
  onFit: () => void
}

/** 节点关系图顶部工具栏：展示高亮链路/问题焦点胶囊、计数摘要与缩放适应按钮。 */
export function ActionGraphToolbar({
  highlightTip,
  problemHighlight,
  problemAnswerCount,
  problemFocusId,
  actionCount,
  referenceCount,
  zoom,
  extraControls,
  onFocusHighlightTip,
  onLocateNode,
  onClearHighlight,
  onChangeZoom,
  onFit,
}: ActionGraphToolbarProps) {
  const highlightTipLabel = highlightTip ? (highlightTip.expressionTitle?.trim() || highlightTip.title?.trim() || '当前观点') : ''

  return (
    <div className="action-graph-toolbar">
      {highlightTip ? (
        <div className="action-graph-highlight max-w-[60%]">
          <button
            className="inline-flex min-w-0 items-center gap-1.5 border-0 bg-transparent p-0 text-signal hover:underline"
            type="button"
            title={`回到并定位：${highlightTipLabel}`}
            onClick={() => onFocusHighlightTip(highlightTip.uuid)}
          >
            <GitBranch size={14} className="shrink-0" />
            <span className="truncate">{highlightTipLabel}</span>
          </button>
          <div className="flex shrink-0 items-center gap-1">
            <button className="action-graph-icon-button border-0 text-signal" type="button" title="定位当前观点" onClick={() => onFocusHighlightTip(highlightTip.uuid)}><LocateFixed size={15} /></button>
            <button className="action-graph-icon-button border-0 text-signal" type="button" title="取消引用高亮" onClick={onClearHighlight}><X size={15} /></button>
          </div>
        </div>
      ) : problemHighlight ? (
        <div className="action-graph-highlight max-w-[64%]" data-problem-graph-highlight={problemHighlight.problemUuid}>
          <span className="inline-flex min-w-0 items-center gap-1.5 text-signal" title={problemHighlight.title}>
            <Target size={14} className="shrink-0" />
            <span className="truncate">{problemHighlight.title}</span>
            <span className="shrink-0 text-[11px] tabular-nums opacity-75">· {problemAnswerCount} 条回答</span>
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {problemFocusId && (
              <button
                className="action-graph-icon-button border-0 text-signal"
                type="button"
                title={problemHighlight.kind === 'discuss' ? '定位最新回答' : '定位当前最佳回答'}
                onClick={() => onLocateNode(problemFocusId)}
              >
                <LocateFixed size={15} />
              </button>
            )}
            <button className="action-graph-icon-button border-0 text-signal" type="button" title="退出问题高亮" onClick={onClearHighlight}><X size={15} /></button>
          </div>
        </div>
      ) : (
        <span className="text-xs tabular-nums text-muted">{actionCount} 条观点 · {referenceCount} 条引用</span>
      )}
      <div className="action-graph-zoom-controls">
        <button className="action-graph-icon-button" type="button" title="缩小画布" disabled={zoom <= GRAPH_ZOOM.min} onClick={() => onChangeZoom(-1)}><Minus size={14} /></button>
        <output className="action-graph-zoom-value">{Math.round(zoom * 100)}%</output>
        <button className="action-graph-icon-button" type="button" title="放大画布" disabled={zoom >= GRAPH_ZOOM.max} onClick={() => onChangeZoom(1)}><Plus size={14} /></button>
        <button className="action-graph-icon-button" type="button" title="适应画布" onClick={onFit}><Scan size={14} /></button>
        {extraControls}
      </div>
    </div>
  )
}
