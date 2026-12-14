import { ChevronDown, ChevronUp, Footprints, Info, Link2, Lock, Plus, Sparkles, Target, Waypoints, X } from 'lucide-react'
import { useState } from 'react'
import {
  EXPRESSION_MAX_CITATIONS,
  EXPRESSION_MAX_EVIDENCE_ACTIONS,
  SELF_CITATION_FIXED_OPINION,
} from '../../../entities/expression/model/limits'
import type {
  EvidenceActionView,
  ExpressionCitationStance,
} from '../../../entities/expression/model/types'
import { ProblemKindBadge } from '../../../entities/problem/ui/ProblemKindBadge'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import type { SelectedCitationItem } from './ExpressionCitationPickerDialog'
import type { SelectedProblemItem } from './ExpressionProblemPickerDialog'

type Props = {
  graphUuid: string
  selectedProblem: SelectedProblemItem | null
  selectedActions: EvidenceActionView[]
  selectedCitations: SelectedCitationItem[]
  onOpenProblemPicker: () => void
  onRemoveProblem: () => void
  onOpenActionPicker: () => void
  onRemoveAction: (uuid: string) => void
  onOpenCitationPicker: () => void
  onRemoveCitation: (sourceUuid: string) => void
}

const stanceMeta: Record<ExpressionCitationStance, { label: string; badgeCls: string }> = {
  adopt: { label: '认可', badgeCls: 'border-adopt/50 bg-adopt/12 text-adopt' },
  doubt: { label: '质疑', badgeCls: 'border-warning/50 bg-warning/12 text-warning' },
  reject: { label: '反对', badgeCls: 'border-coral/50 bg-coral/12 text-coral' },
}

/** 写观点工作台「关联」Tab：展示已关联的问题（最多 1 个）、行动依据与引用观点；引文态度与理由只由 AI 依对话回填。 */
export function ExpressionComposerRelationsTab({
  graphUuid,
  selectedProblem,
  selectedActions,
  selectedCitations,
  onOpenProblemPicker,
  onRemoveProblem,
  onOpenActionPicker,
  onRemoveAction,
  onOpenCitationPicker,
  onRemoveCitation,
}: Props) {
  const [expandedActionIds, setExpandedActionIds] = useState<Set<string>>(() => new Set())
  const [expandedCitationIds, setExpandedCitationIds] = useState<Set<string>>(() => new Set())

  const toggleExpandedAction = (uuid: string) => {
    setExpandedActionIds((curr) => {
      const next = new Set(curr)
      if (next.has(uuid)) next.delete(uuid)
      else next.add(uuid)
      return next
    })
  }

  const toggleExpandedCitation = (uuid: string) => {
    setExpandedCitationIds((curr) => {
      const next = new Set(curr)
      if (next.has(uuid)) next.delete(uuid)
      else next.add(uuid)
      return next
    })
  }

  return (
    <div className="h-full overflow-y-auto overscroll-contain bg-paper px-6 py-6 thin-scroll" data-composer-relations>
      <div className="grid gap-8">
        {/* 1. 关联问题（最多 1 个） */}
        <section className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                <Target size={15} className="text-signal" />
                关联问题
              </h2>
              <span className="text-xs tabular-nums text-muted">
                {selectedProblem ? '已选 1/1' : '最多选 1 个'}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenProblemPicker}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-copy transition hover:border-signal/40 hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              <Plus size={13} />
              {selectedProblem ? '更换问题' : '选择问题'}
            </button>
          </div>

          {!selectedProblem ? (
            <p className="rounded-xl border border-dashed border-line bg-surface/50 px-4 py-6 text-center text-xs leading-6 text-muted">
              暂未关联问题，点击右上角「选择问题」从本引文图中挑选（最多 1 个，选中后需在 AI 对话中满足问题规则才能发布）。
            </p>
          ) : (
            <div
              data-selected-problem={selectedProblem.uuid}
              className="min-w-0 overflow-hidden rounded-xl border border-line/80 bg-surface"
            >
              <div className="flex min-w-0 items-start gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <ProblemKindBadge kind={selectedProblem.kind} />
                    <p className="min-w-0 flex-1 text-sm font-medium leading-6 wrap-break-word text-ink">
                      {selectedProblem.title}
                    </p>
                  </div>
                  {selectedProblem.ruleText.trim() && (
                    <div className="mt-2.5 rounded-lg border border-line/70 bg-paper/80 px-3 py-2 text-xs text-copy" data-selected-problem-rule>
                      <MarkdownContent markdown={selectedProblem.ruleText} showImageCaptions={false} />
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  title="取消关联这个问题"
                  onClick={onRemoveProblem}
                  className="mt-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* 2. 已选行动依据 */}
        <section className="grid gap-3 border-t border-line/70 pt-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                <Footprints size={15} className="text-signal" />
                行动依据
              </h2>
              <span className="text-xs tabular-nums text-muted">
                已选 {selectedActions.length} / {EXPRESSION_MAX_EVIDENCE_ACTIONS}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenActionPicker}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-copy transition hover:border-signal/40 hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              <Plus size={13} />
              选择行动
            </button>
          </div>

          {selectedActions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line bg-surface/50 px-4 py-6 text-center text-xs leading-6 text-muted">
              暂未关联行动依据，点击右上角「选择行动」从个人行动库中挑选。
            </p>
          ) : (
            <div className="flex min-w-0 flex-col gap-2.5">
              {selectedActions.map((act) => {
                const summary = getMarkdownSummary(act.markdown)
                const hasMarkdown = Boolean(act.markdown.trim())
                const expanded = expandedActionIds.has(act.uuid)
                return (
                  <div
                    key={act.uuid}
                    data-selected-action={act.uuid}
                    className="flex min-w-0 items-start gap-3 overflow-hidden rounded-xl border border-line/80 bg-surface px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-start justify-between gap-3">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium leading-6 text-ink">
                          {act.title || summary.slice(0, 32) || '行动记录'}
                        </span>
                        <div className="flex shrink-0 items-center gap-2.5 pt-0.5 text-[11px] text-muted">
                          <time
                            className="tabular-nums"
                            dateTime={act.createdAt}
                            title={formatFullPublicationTime(act.createdAt)}
                          >
                            {formatPublicationTime(act.createdAt)}
                          </time>
                          {hasMarkdown && (
                            <button
                              type="button"
                              onClick={() => toggleExpandedAction(act.uuid)}
                              className="inline-flex cursor-pointer items-center gap-0.5 border-0 bg-transparent p-0 text-[11px] text-muted transition hover:text-signal"
                              data-action-expand-toggle={act.uuid}
                            >
                              {expanded ? '收起' : '原文'}
                              {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                            </button>
                          )}
                        </div>
                      </div>
                      {expanded && hasMarkdown ? (
                        <div className="mt-2 rounded-lg border border-line/70 bg-paper/80 px-3 py-2 text-xs text-copy">
                          <MarkdownContent markdown={act.markdown} showImageCaptions={false} />
                        </div>
                      ) : summary ? (
                        <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted">{summary}</p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      title="移除这条行动依据"
                      onClick={() => onRemoveAction(act.uuid)}
                      className="mt-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* 3. 已选引用观点（态度与理由仅由 AI 依对话回填，本人观点固定为认可） */}
        <section className="grid gap-3 border-t border-line/70 pt-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                <Link2 size={15} className="text-signal" />
                引用观点
              </h2>
              <span className="text-xs tabular-nums text-muted">
                已选 {selectedCitations.length} / {EXPRESSION_MAX_CITATIONS}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenCitationPicker}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-copy transition hover:border-signal/40 hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              <Plus size={13} />
              选择观点
            </button>
          </div>

          {selectedCitations.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line bg-surface/50 px-4 py-6 text-center text-xs leading-6 text-muted">
              暂未引用观点，点击右上角「选择观点」从本图或其他引文图中挑选；他人观点的态度与理由将由 AI 根据你的对话自动判定回填。
            </p>
          ) : (
            <div className="flex min-w-0 flex-col gap-2.5">
              {selectedCitations.map((item) => {
                const opinionText = (item.opinion ?? '').trim()
                const aiFilled = !item.isSelf && Boolean(item.stance && opinionText)
                const pendingAI = !item.isSelf && !aiFilled
                const stanceInfo = item.stance ? stanceMeta[item.stance] : null
                const fullSourceMarkdown = (item.sourceMarkdown || item.sourceSummary || '').trim()
                const expanded = expandedCitationIds.has(item.sourceExpressionUuid)
                const isCrossGraph = Boolean(item.sourceGraphUuid && item.sourceGraphUuid !== graphUuid)
                return (
                  <div
                    key={item.sourceExpressionUuid}
                    data-selected-citation={item.sourceExpressionUuid}
                    data-self-citation-locked={item.isSelf ? 'true' : undefined}
                    data-citation-pending-ai={pendingAI ? 'true' : undefined}
                    data-ai-filled-citation={aiFilled ? 'true' : undefined}
                    data-cross-graph-citation={isCrossGraph ? 'true' : undefined}
                    className="min-w-0 overflow-hidden rounded-xl border border-line/80 bg-surface"
                  >
                    <div className="flex min-w-0 items-start gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center justify-between gap-2">
                          <span className="min-w-0 flex-1 truncate text-sm font-medium leading-6 text-ink">
                            {item.sourceTitle || '观点'}
                          </span>
                          <div className="flex shrink-0 items-center gap-2 text-xs text-muted">
                            {(item.isSelf || item.sourceAuthorName) && (
                              <span className="inline-flex items-center gap-1.5">
                                {item.isSelf && (
                                  <span className="rounded bg-soft px-1.5 py-0.5 text-[10px] font-medium text-signal">本人</span>
                                )}
                                {item.sourceAuthorName}
                              </span>
                            )}
                            {fullSourceMarkdown && (
                              <button
                                type="button"
                                onClick={() => toggleExpandedCitation(item.sourceExpressionUuid)}
                                className="inline-flex cursor-pointer items-center gap-0.5 border-0 bg-transparent p-0 text-[11px] text-muted transition hover:text-signal"
                                data-citation-expand-toggle={item.sourceExpressionUuid}
                              >
                                {expanded ? '收起' : '原文'}
                                {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                              </button>
                            )}
                          </div>
                        </div>
                        {isCrossGraph && item.sourceGraphTitle && (
                          <div className="mt-1">
                            <span className="inline-flex max-w-full items-center gap-1 truncate rounded bg-soft px-1.5 py-0 text-[10px] leading-4 text-muted">
                              <Waypoints size={10} className="shrink-0 text-signal/80" />
                              <span className="truncate">跨图来自《{item.sourceGraphTitle}》</span>
                            </span>
                          </div>
                        )}
                        {expanded && fullSourceMarkdown ? (
                          <div className="mt-2 rounded-lg border border-line/70 bg-paper/80 px-3 py-2 text-xs text-copy">
                            <MarkdownContent markdown={fullSourceMarkdown} showImageCaptions={false} />
                          </div>
                        ) : item.sourceSummary ? (
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted">{item.sourceSummary}</p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        title="移除这条引用"
                        onClick={() => onRemoveCitation(item.sourceExpressionUuid)}
                        className="mt-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                      >
                        <X size={14} />
                      </button>
                    </div>

                    <div className="border-t border-line/60 px-4 py-3">
                      {item.isSelf ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex shrink-0 items-center rounded-full border border-adopt/50 bg-adopt/12 px-2.5 py-0.5 text-xs font-medium text-adopt">
                            认可
                          </span>
                          <span className="inline-flex min-h-8 min-w-[200px] flex-1 items-center gap-1.5 rounded-lg border border-line/70 bg-soft/60 px-3 py-1.5 text-xs text-muted select-none">
                            <Lock size={12} className="shrink-0 opacity-75" />
                            <span className="break-words">{SELF_CITATION_FIXED_OPINION}</span>
                          </span>
                        </div>
                      ) : aiFilled && stanceInfo ? (
                        <div className="flex flex-wrap items-start gap-2">
                          <span className={`mt-1 inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${stanceInfo.badgeCls}`}>
                            {stanceInfo.label}
                          </span>
                          <div className="flex min-h-8 min-w-[200px] flex-1 items-start gap-1.5 rounded-lg border border-line/70 bg-paper px-3 py-1.5 text-xs leading-5 text-copy">
                            <Sparkles size={12} className="mt-1 shrink-0 text-signal" />
                            <span className="min-w-0 flex-1 break-words">{opinionText}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 rounded-lg border border-dashed border-signal/35 bg-signal-soft/30 px-3 py-2 text-xs text-copy">
                          <Sparkles size={13} className="shrink-0 text-signal" />
                          <span>待在「AI 对话」中说明你的看法，由 AI 自动判定态度并填写理由</span>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
              {selectedCitations.every((item) => item.sourceGraphUuid && item.sourceGraphUuid !== graphUuid) && (
                <p
                  data-cross-graph-only-hint
                  className="flex items-start gap-1.5 rounded-lg border border-line/70 bg-surface/60 px-3 py-2 text-xs leading-5 text-muted"
                >
                  <Info size={13} className="mt-0.5 shrink-0 text-signal/80" />
                  <span>当前仅引用了其他引文图的观点，发布后将展示在右侧观点列表中；待与本图观点建立引用后会出现在左侧关系图。</span>
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
