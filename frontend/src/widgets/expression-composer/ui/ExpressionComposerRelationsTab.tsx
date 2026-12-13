import { Check, Footprints, Link2, Plus } from 'lucide-react'
import { EXPRESSION_CITATION_OPINION_LIMIT } from '../../../entities/expression/model/limits'
import type {
  CitationInput,
  ExpressionCitationStance,
  ExpressionView,
} from '../../../entities/expression/model/types'
import type { PersonalActionView } from '../../../entities/personal-action/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'

type Props = {
  myActions: PersonalActionView[]
  citableOthers: ExpressionView[]
  selectedActionUuids: string[]
  selectedCitations: CitationInput[]
  onToggleAction: (uuid: string) => void
  onOpenQuickAction: () => void
  onToggleCitation: (sourceUuid: string) => void
  onUpdateCitation: (sourceUuid: string, patch: Partial<CitationInput>) => void
}

const stanceOptions: Array<{ value: ExpressionCitationStance; label: string; activeCls: string }> = [
  { value: 'adopt', label: '认可', activeCls: 'border-adopt/50 bg-adopt/12 text-adopt' },
  { value: 'doubt', label: '质疑', activeCls: 'border-warning/50 bg-warning/12 text-warning' },
  { value: 'reject', label: '反对', activeCls: 'border-coral/50 bg-coral/12 text-coral' },
]

/** 写观点工作台「关联」Tab：全宽舒展地选择个人行动依据与本引文图他人观点引用。 */
export function ExpressionComposerRelationsTab({
  myActions,
  citableOthers,
  selectedActionUuids,
  selectedCitations,
  onToggleAction,
  onOpenQuickAction,
  onToggleCitation,
  onUpdateCitation,
}: Props) {
  return (
    <div className="h-full overflow-y-auto overscroll-contain bg-paper px-6 py-6 thin-scroll" data-composer-relations>
      <div className="grid gap-8">
        {/* 1. 行动依据 */}
        <section className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                <Footprints size={15} className="text-signal" />
                行动依据
              </h2>
              <span className="text-xs tabular-nums text-muted">已选 {selectedActionUuids.length}</span>
            </div>
            <button
              type="button"
              onClick={onOpenQuickAction}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-copy transition hover:border-signal/40 hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              <Plus size={13} />
              快捷记行动
            </button>
          </div>

          {myActions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line bg-surface/50 px-4 py-6 text-center text-xs leading-6 text-muted">
              你的行动库暂无记录，可点击右上角「快捷记行动」补充一条，或直接引用他人观点。
            </p>
          ) : (
            <div className="grid gap-2.5">
              {myActions.map((act) => {
                const checked = selectedActionUuids.includes(act.uuid)
                const summary = getMarkdownSummary(act.markdown)
                return (
                  <button
                    key={act.uuid}
                    type="button"
                    data-checked={checked}
                    onClick={() => onToggleAction(act.uuid)}
                    className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${checked ? 'border-signal/50 bg-signal-soft/45' : 'border-line/80 bg-surface hover:border-signal/30'}`}
                  >
                    <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border transition-colors ${checked ? 'border-signal bg-signal text-white' : 'border-line bg-paper'}`}>
                      {checked && <Check size={11} strokeWidth={2.6} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <span className="min-w-0 truncate text-sm font-medium leading-6 text-ink">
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
                  </button>
                )
              })}
            </div>
          )}
        </section>

        {/* 2. 引用本引文图他人观点（禁止自引） */}
        <section className="grid gap-3 border-t border-line/70 pt-7">
          <div className="flex items-center gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Link2 size={15} className="text-signal" />
              引用观点
            </h2>
            <span className="text-xs tabular-nums text-muted">已选 {selectedCitations.length}</span>
          </div>

          {citableOthers.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line bg-surface/50 px-4 py-6 text-center text-xs leading-6 text-muted">
              当前引文图暂无其他作者的观点可供引用。
            </p>
          ) : (
            <div className="grid gap-2.5">
              {citableOthers.map((other) => {
                const picked = selectedCitations.find((c) => c.sourceExpressionUuid === other.uuid)
                const summary = getMarkdownSummary(other.markdown)
                return (
                  <div
                    key={other.uuid}
                    data-checked={Boolean(picked)}
                    className={`rounded-xl border transition ${picked ? 'border-signal/50 bg-signal-soft/35' : 'border-line/80 bg-surface hover:border-signal/30'}`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleCitation(other.uuid)}
                      className="flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                    >
                      <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border transition-colors ${picked ? 'border-signal bg-signal text-white' : 'border-line bg-paper'}`}>
                        {picked && <Check size={11} strokeWidth={2.6} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="min-w-0 truncate text-sm font-medium leading-6 text-ink">
                            {other.title || summary.slice(0, 32) || '观点'}
                          </span>
                          <span className="shrink-0 text-xs text-muted">
                            {other.author?.name || other.authorUuid}
                          </span>
                        </div>
                        {summary && (
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted">{summary}</p>
                        )}
                      </div>
                    </button>

                    {picked && (
                      <div className="border-t border-line/60 px-4 py-3 pl-11">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex shrink-0 items-center gap-1.5">
                            {stanceOptions.map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => onUpdateCitation(other.uuid, { stance: opt.value })}
                                className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${picked.stance === opt.value ? opt.activeCls : 'border-line bg-surface text-muted hover:text-ink'}`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            maxLength={EXPRESSION_CITATION_OPINION_LIMIT}
                            value={picked.opinion ?? ''}
                            onChange={(e) => onUpdateCitation(other.uuid, { opinion: e.target.value })}
                            placeholder="补充引用理由（选填，最多 256 字）"
                            className="h-8 min-w-[200px] flex-1 rounded-lg border border-line bg-surface px-3 text-xs text-ink outline-none transition focus:border-signal"
                          />
                        </div>
                      </div>
                    )}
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
