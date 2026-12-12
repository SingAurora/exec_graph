import { Check, ChevronDown, ChevronUp, Footprints, Link2, Plus } from 'lucide-react'
import type {
  CitationInput,
  ExpressionCitationStance,
  ExpressionView,
} from '../../../entities/expression/model/types'
import type { PersonalActionView } from '../../../entities/personal-action/model/types'

type Props = {
  open: boolean
  onToggleOpen: () => void
  expressionPrompt?: string
  myActions: PersonalActionView[]
  citableOthers: ExpressionView[]
  selectedActionUuids: string[]
  selectedCitations: CitationInput[]
  onToggleAction: (uuid: string) => void
  onOpenQuickAction: () => void
  onToggleCitation: (sourceUuid: string) => void
  onUpdateCitation: (sourceUuid: string, patch: Partial<CitationInput>) => void
}

/** 写观点工作台左侧的「三个推理前提」折叠区：引文图规范、个人行动依据与本引文图他人观点引用。 */
export function ExpressionComposerPremises({
  open,
  onToggleOpen,
  expressionPrompt,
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
    <div className="shrink-0 rounded-xl border border-line bg-surface">
      <button
        type="button"
        onClick={onToggleOpen}
        className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-xs font-medium text-ink"
      >
        <span className="inline-flex items-center gap-2">
          <span>三个推理前提</span>
          <span className="rounded bg-soft px-2 py-0.5 text-[11px] text-muted">
            行动 {selectedActionUuids.length} · 他人引用 {selectedCitations.length}
          </span>
        </span>
        {open ? <ChevronUp size={15} className="text-muted" /> : <ChevronDown size={15} className="text-muted" />}
      </button>

      {open && (
        <div className="grid max-h-[300px] gap-4 overflow-y-auto overscroll-contain border-t border-line/70 p-4 text-xs">
          {/* 1. 引文图规范提示词 */}
          <div>
            <p className="font-medium text-muted">1. 引文图观点规范</p>
            <p className="mt-1.5 rounded-lg bg-soft/70 px-3 py-2 leading-5 text-copy">
              {expressionPrompt?.trim() || '遵循真实行动依据与他人引文边界，清晰推导并给出可核验结论。'}
            </p>
          </div>

          {/* 2. 个人行动库选择 */}
          <div>
            <div className="flex items-center justify-between">
              <p className="inline-flex items-center gap-1.5 font-medium text-muted">
                <Footprints size={12} />
                2. 选用我的行动依据（可跨引文图复用）
              </p>
              <button
                type="button"
                onClick={onOpenQuickAction}
                className="inline-flex cursor-pointer items-center gap-0.5 font-medium text-signal hover:underline"
              >
                <Plus size={12} />
                快捷记行动
              </button>
            </div>
            <div className="mt-2 grid gap-1.5">
              {myActions.length === 0 ? (
                <p className="text-muted">行动库暂无记录，可点右侧快捷记一条，或直接纯引用他人观点。</p>
              ) : (
                myActions.map((act) => {
                  const checked = selectedActionUuids.includes(act.uuid)
                  return (
                    <button
                      key={act.uuid}
                      type="button"
                      onClick={() => onToggleAction(act.uuid)}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-left transition ${checked ? 'border-signal bg-signal-soft/60 text-ink' : 'border-line/70 bg-paper text-copy hover:border-line'}`}
                    >
                      <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border ${checked ? 'border-signal bg-signal text-white' : 'border-line bg-surface'}`}>
                        {checked && <Check size={11} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-ink">{act.title || act.markdown.slice(0, 32)}</span>
                        <span className="line-clamp-1 text-[11px] text-muted">{act.markdown}</span>
                      </span>
                    </button>
                  )
                })
              )}
            </div>
          </div>

          {/* 3. 本引文图他人观点引用（禁止自引） */}
          <div>
            <p className="inline-flex items-center gap-1.5 font-medium text-muted">
              <Link2 size={12} />
              3. 引用本引文图他人的观点（暂不含本人观点）
            </p>
            <div className="mt-2 grid gap-1.5">
              {citableOthers.length === 0 ? (
                <p className="text-muted">本引文图暂无其他作者的观点可引用。</p>
              ) : (
                citableOthers.map((other) => {
                  const picked = selectedCitations.find((c) => c.sourceExpressionUuid === other.uuid)
                  return (
                    <div key={other.uuid} className={`rounded-lg border p-2.5 ${picked ? 'border-signal bg-signal-soft/40' : 'border-line/70 bg-paper'}`}>
                      <button
                        type="button"
                        onClick={() => onToggleCitation(other.uuid)}
                        className="flex w-full cursor-pointer items-start gap-2.5 text-left"
                      >
                        <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border ${picked ? 'border-signal bg-signal text-white' : 'border-line bg-surface'}`}>
                          {picked && <Check size={11} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-ink">{other.title || other.markdown.slice(0, 32)}</span>
                          <span className="text-[11px] text-muted">作者：{other.author?.name || other.authorUuid}</span>
                        </span>
                      </button>
                      {picked && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 pl-6">
                          {(['adopt', 'doubt', 'reject'] as ExpressionCitationStance[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => onUpdateCitation(other.uuid, { stance: st })}
                              className={`cursor-pointer rounded-full border px-2 py-0.5 text-[11px] ${picked.stance === st ? 'border-signal bg-signal text-white' : 'border-line bg-surface text-muted'}`}
                            >
                              {st === 'adopt' ? '认可' : st === 'doubt' ? '质疑' : '反对'}
                            </button>
                          ))}
                          <input
                            type="text"
                            value={picked.opinion ?? ''}
                            onChange={(e) => onUpdateCitation(other.uuid, { opinion: e.target.value })}
                            placeholder="可选：补充一句引用理由"
                            className="h-7 min-w-[160px] flex-1 rounded border border-line bg-surface px-2 text-xs text-ink outline-none focus:border-signal"
                          />
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
