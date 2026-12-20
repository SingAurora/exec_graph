import { useState, type RefObject } from 'react'
import {
  PROBLEM_RULE_LIMIT,
  PROBLEM_TITLE_LIMIT,
  validateProblemRuleText,
  validateProblemTitle,
  type ProblemView,
} from '../../../entities/problem/model/types'
import { Dialog } from '../../../shared/ui/dialog/Dialog'

export type ProblemFormValues = {
  title: string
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
  const [ruleText, setRuleText] = useState(problem?.ruleText ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const titleError = validateProblemTitle(title)
  const ruleError = validateProblemRuleText(ruleText)
  const titleLength = [...title.trim()].length
  const ruleLength = [...ruleText.trim()].length
  const canSubmit = Boolean(title.trim() && ruleText.trim() && !titleError && !ruleError && !saving)

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSaving(true)
    setError('')
    try {
      await onSubmit({
        title: title.trim(),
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
      className="mt-5 grid gap-4"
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
            placeholder="写明你想提出或探讨的问题"
          />
          {titleError && <span className="text-xs text-coral">{titleError}</span>}
        </div>

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between text-sm font-medium">
            <label htmlFor="problem-rule-text">问题规则</label>
            <span className={`text-xs tabular-nums ${ruleError ? 'text-coral' : 'text-muted'}`}>
              {ruleLength}/{PROBLEM_RULE_LIMIT}
            </span>
          </div>
          <textarea
            id="problem-rule-text"
            className="form-input min-h-32 resize-y leading-6"
            rows={5}
            required
            value={ruleText}
            onChange={(event) => setRuleText(event.target.value)}
            placeholder="写明回答需要满足哪些真实行动、事实依据或引用要求…"
          />
          {ruleError && <span className="text-xs text-coral">{ruleError}</span>}
        </div>

        {error && <p className="text-xs text-coral">{error}</p>}
        <div className="mt-1 flex justify-end gap-2">
          <button className="quiet-button" type="button" onClick={onClose}>取消</button>
          <button className="primary-button" type="submit" disabled={!canSubmit}>
            {saving ? '提交中…' : isEdit ? '保存修改' : '发起问题'}
          </button>
        </div>
      </fieldset>
    </form>
  )
}

/** 发起或编辑引文图下问题的弹窗。 */
export function CreateProblemDialog({ problem, returnFocusRef, onClose, onSubmit }: CreateProblemDialogProps) {
  const isEdit = Boolean(problem)
  return (
    <Dialog
      open
      title={isEdit ? '编辑问题' : '发起问题'}
      description="写明问题标题与回应规则，回答观点提交前会对照规则完成核验。"
      className="max-h-[min(86dvh,720px)] w-[min(calc(100%-32px),600px)] overflow-y-auto rounded-lg p-[26px]"
      returnFocusRef={returnFocusRef}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <CreateProblemForm problem={problem} onClose={onClose} onSubmit={onSubmit} />
    </Dialog>
  )
}
