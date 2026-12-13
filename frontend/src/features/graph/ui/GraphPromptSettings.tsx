import { RotateCcw } from 'lucide-react'
import { GRAPH_DIRECTION_LIMIT } from '../../../entities/graph/model/limits'
import { HelpPopover } from '../../../shared/ui/help/HelpPopover'
import type { PromptDefaults } from '../api/commands'

type GraphPromptSettingsProps = {
  values: PromptDefaults
  onChange: (values: PromptDefaults) => void
  onRestoreDefault?: () => void
  canRestoreDefault?: boolean
  error: string
  readOnly?: boolean
  className?: string
}

/** 引文图观点提示词编辑/只读区块（由 GRAPH_PROMPT_FEATURE_ENABLED 开关控制显示）。 */
export function PromptSettings({
  values,
  onChange,
  onRestoreDefault,
  canRestoreDefault = false,
  error,
  readOnly = false,
  className = 'mt-2 border-t border-line pt-5',
}: GraphPromptSettingsProps) {
  const length = [...values.expression].length
  const overLimit = length > GRAPH_DIRECTION_LIMIT
  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <h3 className="text-sm font-semibold text-ink">观点提示词</h3>
          <HelpPopover name="graph-directions" />
        </div>
        {!readOnly && canRestoreDefault && onRestoreDefault && (
          <button className="text-button" type="button" onClick={onRestoreDefault}>
            <RotateCcw size={13} />恢复默认
          </button>
        )}
      </div>
      <div className="mt-3 grid gap-3">
        {error && <p className="rounded-md border border-line bg-paper px-3 py-2 text-[11px] leading-5 text-coral">{error}</p>}
        <label className="grid gap-1.5 text-xs font-semibold text-ink">
          <span className="flex items-center justify-between gap-3">
            提示词内容
            <span className={`shrink-0 text-[10px] font-normal tabular-nums ${overLimit ? 'text-coral' : 'text-muted'}`}>{length}/{GRAPH_DIRECTION_LIMIT}</span>
          </span>
          <textarea
            className={!readOnly
              ? 'min-h-40 max-h-72 resize-y overflow-y-auto rounded-md border border-line bg-paper px-3 py-2.5 text-[12px] font-normal leading-[1.7] text-ink outline-none focus:border-signal focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--signal)_14%,transparent)]'
              : 'min-h-40 max-h-72 resize-y overflow-y-auto rounded-md border border-line bg-soft/50 px-3 py-2.5 text-[12px] font-normal leading-[1.7] text-muted outline-none'}
            value={values.expression}
            maxLength={GRAPH_DIRECTION_LIMIT}
            readOnly={readOnly}
            onChange={readOnly ? undefined : (event) => onChange({ ...values, expression: event.target.value })}
          />
        </label>
        {readOnly && <p className="text-[11px] leading-5 text-muted">引文图提示词当前只读。</p>}
      </div>
    </div>
  )
}
