import { Check, ChevronDown, ChevronRight, Footprints, Link2, LoaderCircle, Plus, Search, Waypoints } from 'lucide-react'
import { useState } from 'react'
import {
  EXPRESSION_MAX_CITATIONS,
  EXPRESSION_MAX_EVIDENCE_ACTIONS,
} from '../../../entities/expression/model/limits'
import type {
  EvidenceActionView,
  ExpressionToolTraceView,
  SuggestedCitationView,
} from '../../../entities/expression/model/types'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'

export type ComposerLiveToolStep = {
  tool: string
  label: string
  summary?: string
  done: boolean
}

export type ComposerLiveProgress = {
  status: string
  steps: ComposerLiveToolStep[]
}

export type ComposerMessageExtra = {
  toolTraces: ExpressionToolTraceView[]
  suggestedActions: EvidenceActionView[]
  suggestedCitations: SuggestedCitationView[]
}

/** 展示 AI 当前正在执行的实时检索步骤与阶段状态（由 SSE 进度事件驱动）。 */
export function AssistantLiveProgressCard({ progress }: { progress?: ComposerLiveProgress | null }) {
  const statusText = progress?.status || 'AI 检索与思考中…'
  const steps = progress?.steps ?? []
  return (
    <div className="grid gap-2 rounded-xl border border-line/75 bg-surface/80 px-3.5 py-2.5 text-xs" data-chat-sending="true">
      <div className="flex items-center gap-2 text-copy">
        <LoaderCircle size={14} className="shrink-0 animate-spin text-signal" />
        <span className="font-medium">{statusText}</span>
      </div>
      {steps.length > 0 && (
        <ul className="grid gap-1 border-t border-line/60 pt-2">
          {steps.map((step, idx) => (
            <li key={`${step.tool}-${idx}`} className="flex items-center justify-between gap-3 text-[11px]">
              <span className="inline-flex min-w-0 items-center gap-1.5 text-copy">
                {step.done ? (
                  <Check size={11} className="shrink-0 text-adopt" />
                ) : (
                  <LoaderCircle size={11} className="shrink-0 animate-spin text-signal" />
                )}
                <span className="truncate font-medium">{step.done ? step.label : `正在${step.label}…`}</span>
              </span>
              {step.summary && <span className="min-w-0 truncate text-muted">{step.summary}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** 展示单条 AI 回复背后的只读工具检索轨迹（默认折叠，点击展开明细）。 */
export function AssistantToolTraceBar({ traces }: { traces: ExpressionToolTraceView[] }) {
  const [expanded, setExpanded] = useState(false)
  if (traces.length === 0) return null

  return (
    <div className="rounded-lg border border-line/70 bg-surface/70 px-3 py-1.5 text-xs" data-ai-tool-traces>
      <button
        type="button"
        onClick={() => setExpanded((curr) => !curr)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent p-0 text-left text-[11px] text-muted transition hover:text-ink"
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Search size={12} className="shrink-0 text-signal" />
          <span className="font-medium text-copy">已主动查阅 {traces.length} 项平台资料</span>
          {!expanded && (
            <span className="truncate opacity-80">
              · {traces.map((item) => item.label).join(' / ')}
            </span>
          )}
        </span>
        {expanded ? <ChevronDown size={13} className="shrink-0" /> : <ChevronRight size={13} className="shrink-0" />}
      </button>

      {expanded && (
        <ul className="mt-2 grid gap-1 border-t border-line/60 pt-2">
          {traces.map((trace, idx) => (
            <li key={`${trace.tool}-${idx}`} className="flex items-center justify-between gap-3 text-[11px]">
              <span className="shrink-0 font-medium text-copy">{trace.label}</span>
              <span className="min-w-0 truncate text-muted">{trace.summary}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

type SuggestionsProps = {
  graphUuid: string
  actions: EvidenceActionView[]
  citations: SuggestedCitationView[]
  selectedActionIds: Set<string>
  selectedCitationIds: Set<string>
  onAdoptAction: (action: EvidenceActionView) => void
  onAdoptCitation: (citation: SuggestedCitationView) => void
}

/** 展示 AI 检索发现的推荐行动与推荐引用观点，支持作者一键确认加入关联。 */
export function AssistantSuggestedRelationsCard({
  graphUuid,
  actions,
  citations,
  selectedActionIds,
  selectedCitationIds,
  onAdoptAction,
  onAdoptCitation,
}: SuggestionsProps) {
  if (actions.length === 0 && citations.length === 0) return null
  const actionsAtLimit = selectedActionIds.size >= EXPRESSION_MAX_EVIDENCE_ACTIONS
  const citationsAtLimit = selectedCitationIds.size >= EXPRESSION_MAX_CITATIONS

  return (
    <div
      data-ai-suggested-relations
      className="mt-1 grid gap-2 rounded-xl border border-signal/25 bg-signal-soft/25 p-3"
    >
      <p className="text-[11px] font-medium text-signal">AI 找到的相关素材（点击加入关联）</p>
      <div className="grid gap-1.5">
        {actions.map((act) => {
          const added = selectedActionIds.has(act.uuid)
          const disabled = added || actionsAtLimit
          const summary = getMarkdownSummary(act.markdown)
          return (
            <div
              key={act.uuid}
              data-suggested-action={act.uuid}
              className="flex items-start justify-between gap-3 rounded-lg border border-line/80 bg-surface px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
                  <Footprints size={12} className="shrink-0 text-signal" />
                  <span className="truncate">{act.title || '个人行动记录'}</span>
                </div>
                {summary && <p className="mt-0.5 line-clamp-1 text-[11px] text-muted">{summary}</p>}
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onAdoptAction(act)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${added ? 'cursor-default border-adopt/35 bg-adopt/10 text-adopt' : disabled ? 'cursor-not-allowed border-line bg-paper text-muted opacity-60' : 'cursor-pointer border-signal/35 bg-signal-soft/60 text-signal hover:bg-signal-soft'}`}
              >
                {added ? <><Check size={11} />已加入</> : <><Plus size={11} />加入行动</>}
              </button>
            </div>
          )
        })}

        {citations.map((cite) => {
          const added = selectedCitationIds.has(cite.uuid)
          const disabled = added || citationsAtLimit
          const isCrossGraph = Boolean(cite.graphUuid && cite.graphUuid !== graphUuid)
          const summary = getMarkdownSummary(cite.markdown)
          return (
            <div
              key={cite.uuid}
              data-suggested-citation={cite.uuid}
              className="flex items-start justify-between gap-3 rounded-lg border border-line/80 bg-surface px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink">
                  <Link2 size={12} className="shrink-0 text-signal" />
                  <span className="truncate">{cite.title || '观点'}</span>
                  <span className="text-[11px] font-normal text-muted">· {cite.authorName || '作者'}</span>
                  {isCrossGraph && cite.graphTitle && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-soft px-1.5 py-0 text-[10px] font-normal text-muted">
                      <Waypoints size={9} className="text-signal/80" />
                      来自《{cite.graphTitle}》
                    </span>
                  )}
                </div>
                {summary && <p className="mt-0.5 line-clamp-1 text-[11px] text-muted">{summary}</p>}
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onAdoptCitation(cite)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${added ? 'cursor-default border-adopt/35 bg-adopt/10 text-adopt' : disabled ? 'cursor-not-allowed border-line bg-paper text-muted opacity-60' : 'cursor-pointer border-signal/35 bg-signal-soft/60 text-signal hover:bg-signal-soft'}`}
              >
                {added ? <><Check size={11} />已加入</> : <><Plus size={11} />加入引用</>}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
