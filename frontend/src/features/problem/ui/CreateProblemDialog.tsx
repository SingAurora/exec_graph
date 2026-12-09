import { useState, type RefObject } from 'react'
import {
  PROBLEM_CITATION_RULE_DESCRIPTIONS,
  PROBLEM_CITATION_RULE_LABELS,
  PROBLEM_DESCRIPTION_LIMIT,
  PROBLEM_RULE_LIMIT,
  PROBLEM_TITLE_LIMIT,
  validateProblemDescription,
  validateProblemRuleText,
  validateProblemTitle,
  type ProblemCitationRule,
  type ProblemView,
} from '../../../entities/problem/model/types'
import { Dialog } from '../../../shared/ui/dialog/Dialog'

const citationRuleOptions: ProblemCitationRule[] = ['cite_best', 'cite_latest', 'open']

export type ProblemFormValues = {
  title: string
  descriptionMarkdown: string
  citationRule: ProblemCitationRule
  ruleText: string
}

type CreateProblemDialogProps = {
  problem?: ProblemView
  returnFocusRef?: RefObject<HTMLElement | null>
  onClose: () => void
  onSubmit: (values: ProblemFormValues) => void | Promise<void>
}

/** 发起或编辑问题的纯表单主体。 */
export function CreateProblemForm({ problem, onClose, onSubmit }: Omit<CreateProblemDialogProps, 'returnFocusRef'>) {
  const isEdit = Boolean(problem)
  const [title, setTitle] = useState(problem?.title ?? '')
  const [descriptionMarkdown, setDescriptionMarkdown] = useState(problem?.descriptionMarkdown ?? '')
  const [citationRule, setCitationRule] = useState<ProblemCitationRule>(problem?.citationRule ?? 'cite_best')
  const [ruleText, setRuleText] = useState(problem?.ruleText ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const titleError = validateProblemTitle(title)
  const descriptionError = validateProblemDescription(descriptionMarkdown)
  const ruleError = validateProblemRuleText(ruleText)
  const titleLength = [...title.trim()].length
  const descriptionLength = [...descriptionMarkdown.trim()].length
  const ruleLength = [...ruleText.trim()].length
  const canSubmit = Boolean(title.trim() && ruleText.trim() && !titleError && !descriptionError && !ruleError && !saving)

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSaving(true)
    setError('')
    try {
      await onSubmit({
        title: title.trim(),
        descriptionMarkdown: descriptionMarkdown.trim(),
        citationRule,
        ruleText: ruleText.trim(),
      })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : (isEdit ? '保存失败，请重试' : '发起失败，请重试'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="mt-5 grid gap-3.5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void handleSubmit()
      }}
    >
      <fieldset className="contents" disabled={saving}>
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between text-sm font-medium">
            <label htmlFor="problem-title">问题标题</label>
            <span className={`text-xs tabular-nums ${titleError ? 'text-coral' : 'text-muted'}`}>
              {titleLength}/{PROBLEM_TITLE_LIMIT}
            </span>
          </div>
          <input
            id="problem-title"
            className="form-input"
            required
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="例如：如何稳定做出拉丝不发硬的溏心蛋？"
          />
          {titleError && <span className="text-xs text-coral">{titleError}</span>}
        </div>

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between text-sm font-medium">
            <label htmlFor="problem-desc">
              背景说明 <span className="text-xs font-normal text-muted">可选，支持 Markdown</span>
            </label>
            <span className={`text-xs tabular-nums ${descriptionError ? 'text-coral' : 'text-muted'}`}>
              {descriptionLength}/{PROBLEM_DESCRIPTION_LIMIT}
            </span>
          </div>
          <textarea
            id="problem-desc"
            className="form-input min-h-24 resize-y leading-6"
            rows={3}
            value={descriptionMarkdown}
            onChange={(event) => setDescriptionMarkdown(event.target.value)}
            placeholder="补充适用前提、常见失败现象或已有参考基线"
          />
          {descriptionError && <span className="text-xs text-coral">{descriptionError}</span>}
        </div>

        <div className="grid gap-1.5">
          <span className="text-sm font-medium text-ink">引用演进规则</span>
          <div className="grid gap-2">
            {citationRuleOptions.map((option) => (
              <label
                key={option}
                data-selected={citationRule === option ? 'true' : undefined}
                className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-paper px-3 py-2.5 text-sm transition data-[selected=true]:border-signal data-[selected=true]:bg-signal-soft/50"
              >
                <input
                  className="mt-1 accent-signal"
                  type="radio"
                  name="problem-citation-rule"
                  checked={citationRule === option}
                  onChange={() => setCitationRule(option)}
                />
                <span className="grid gap-0.5">
                  <span className="font-medium text-ink">{PROBLEM_CITATION_RULE_LABELS[option]}</span>
                  <span className="text-xs leading-5 text-muted">{PROBLEM_CITATION_RULE_DESCRIPTIONS[option]}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between text-sm font-medium">
            <label htmlFor="problem-rule-text">
              回应与评优标准 <span className="text-xs font-normal text-muted">支持 Markdown</span>
            </label>
            <span className={`text-xs tabular-nums ${ruleError ? 'text-coral' : 'text-muted'}`}>
              {ruleLength}/{PROBLEM_RULE_LIMIT}
            </span>
          </div>
          <textarea
            id="problem-rule-text"
            className="form-input min-h-28 resize-y leading-6"
            rows={4}
            required
            value={ruleText}
            onChange={(event) => setRuleText(event.target.value)}
            placeholder="向 AI 与参与者说明：有效回答需要满足什么实操条件，什么情况下算超越当前最佳（例如给出准确时长、可复现参数或对照证明）。"
          />
          {ruleError && <span className="text-xs text-coral">{ruleError}</span>}
        </div>

        {error && <p className="text-xs text-coral">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <button className="quiet-button" type="button" onClick={onClose}>取消</button>
          <button className="primary-button" type="submit" disabled={!canSubmit}>
            {saving ? '提交中…' : isEdit ? '保存规则' : '发起问题'}
          </button>
        </div>
      </fieldset>
    </form>
  )
}

/** 发起或编辑行动图下问题的弹窗。 */
export function CreateProblemDialog({ problem, returnFocusRef, onClose, onSubmit }: CreateProblemDialogProps) {
  const isEdit = Boolean(problem)
  return (
    <Dialog
      open
      title={isEdit ? '编辑问题规则' : '发起问题'}
      description="设定一个明确命题与演进规则，之后所有人都可以提交本图内的行动与表达来攻关此问题。"
      className="max-h-[min(86dvh,720px)] w-[min(calc(100%-32px),560px)] overflow-y-auto rounded-lg p-[26px]"
      returnFocusRef={returnFocusRef}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <CreateProblemForm problem={problem} onClose={onClose} onSubmit={onSubmit} />
    </Dialog>
  )
}
