import { Footprints, Link2, Lock, Plus, Target, X } from 'lucide-react'
import {
  EXPRESSION_CITATION_OPINION_LIMIT,
  SELF_CITATION_FIXED_OPINION,
} from '../../../entities/expression/model/limits'
import type {
  CitationInput,
  EvidenceActionView,
  ExpressionCitationStance,
} from '../../../entities/expression/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import type { SelectedCitationItem } from './ExpressionCitationPickerDialog'
import type { SelectedProblemItem } from './ExpressionProblemPickerDialog'

type Props = {
  selectedProblem: SelectedProblemItem | null
  selectedActions: EvidenceActionView[]
  selectedCitations: SelectedCitationItem[]
  onOpenProblemPicker: () => void
  onRemoveProblem: () => void
  onOpenActionPicker: () => void
  onRemoveAction: (uuid: string) => void
  onOpenCitationPicker: () => void
  onRemoveCitation: (sourceUuid: string) => void
  onUpdateCitation: (sourceUuid: string, patch: Partial<CitationInput>) => void
}

const stanceOptions: Array<{ value: ExpressionCitationStance; label: string; activeCls: string }> = [
  { value: 'adopt', label: '认可', activeCls: 'border-adopt/50 bg-adopt/12 text-adopt' },
  { value: 'doubt', label: '质疑', activeCls: 'border-warning/50 bg-warning/12 text-warning' },
  { value: 'reject', label: '反对', activeCls: 'border-coral/50 bg-coral/12 text-coral' },
]

/** 写观点工作台「关联」Tab：展示已关联的问题（最多 1 个）、行动依据与引用观点，按需通过弹窗搜索添加。 */
export function ExpressionComposerRelationsTab({
  selectedProblem,
  selectedActions,
  selectedCitations,
  onOpenProblemPicker,
  onRemoveProblem,
  onOpenActionPicker,
  onRemoveAction,
  onOpenCitationPicker,
  onRemoveCitation,
  onUpdateCitation,
}: Props) {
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
              <div className="flex min-w-0 items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium leading-6 text-ink">
                    {selectedProblem.title}
                  </p>
                  {selectedProblem.ruleText.trim() && (
                    <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-muted">
                      规则：{getMarkdownSummary(selectedProblem.ruleText) || selectedProblem.ruleText.trim()}
                    </p>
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
              <span className="text-xs tabular-nums text-muted">已选 {selectedActions.length}</span>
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
                        <time
                          className="shrink-0 pt-0.5 text-[11px] tabular-nums text-muted"
                          dateTime={act.createdAt}
                          title={formatFullPublicationTime(act.createdAt)}
                        >
                          {formatPublicationTime(act.createdAt)}
                        </time>
                      </div>
                      {summary && (
                        <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted">{summary}</p>
                      )}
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

        {/* 2. 已选引用观点 */}
        <section className="grid gap-3 border-t border-line/70 pt-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                <Link2 size={15} className="text-signal" />
                引用观点
              </h2>
              <span className="text-xs tabular-nums text-muted">已选 {selectedCitations.length}</span>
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
              暂未引用观点，点击右上角「选择观点」从本引文图中挑选。
            </p>
          ) : (
            <div className="flex min-w-0 flex-col gap-2.5">
              {selectedCitations.map((item) => {
                const opinionText = (item.opinion ?? '').trim()
                const opinionLength = [...opinionText].length
                const missingOpinion = !item.isSelf && opinionLength === 0
                const stanceLabel = stanceOptions.find((opt) => opt.value === item.stance)?.label ?? '引用'
                return (
                  <div
                    key={item.sourceExpressionUuid}
                    data-selected-citation={item.sourceExpressionUuid}
                    data-self-citation-locked={item.isSelf ? 'true' : undefined}
                    data-opinion-missing={missingOpinion ? 'true' : undefined}
                    className="min-w-0 overflow-hidden rounded-xl border border-line/80 bg-surface"
                  >
                    <div className="flex min-w-0 items-start gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center justify-between gap-2">
                          <span className="min-w-0 flex-1 truncate text-sm font-medium leading-6 text-ink">
                            {item.sourceTitle || '观点'}
                          </span>
                          {(item.isSelf || item.sourceAuthorName) && (
                            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted">
                              {item.isSelf && (
                                <span className="rounded bg-soft px-1.5 py-0.5 text-[10px] font-medium text-signal">本人</span>
                              )}
                              {item.sourceAuthorName}
                            </span>
                          )}
                        </div>
                        {item.sourceSummary && (
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted">{item.sourceSummary}</p>
                        )}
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
                          <span className="inline-flex h-8 min-w-[200px] flex-1 items-center gap-1.5 rounded-lg border border-line/70 bg-soft/60 px-3 text-xs text-muted select-none">
                            <Lock size={12} className="shrink-0 opacity-75" />
                            <span className="truncate">{SELF_CITATION_FIXED_OPINION}</span>
                          </span>
                        </div>
                      ) : (
                        <div className="grid gap-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex shrink-0 items-center gap-1.5">
                              {stanceOptions.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => onUpdateCitation(item.sourceExpressionUuid, { stance: opt.value })}
                                  className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${item.stance === opt.value ? opt.activeCls : 'border-line bg-paper text-muted hover:text-ink'}`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                            <input
                              type="text"
                              maxLength={EXPRESSION_CITATION_OPINION_LIMIT}
                              value={item.opinion ?? ''}
                              onChange={(e) => onUpdateCitation(item.sourceExpressionUuid, { opinion: e.target.value })}
                              placeholder={`请填写${stanceLabel}理由（必填，最多 ${EXPRESSION_CITATION_OPINION_LIMIT} 字）`}
                              className={`h-8 min-w-[200px] flex-1 rounded-lg border bg-paper px-3 text-xs text-ink outline-none transition focus:border-signal ${missingOpinion ? 'border-warning/70' : 'border-line'}`}
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className={missingOpinion ? 'text-warning' : 'text-muted'}>
                              {missingOpinion ? `请说明你${stanceLabel}该观点的理由` : ''}
                            </span>
                            <span className="tabular-nums text-muted">
                              {opinionLength}/{EXPRESSION_CITATION_OPINION_LIMIT}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
