import { useState, type RefObject } from 'react'
import {
  normalizeProblemKind,
  PROBLEM_KIND_META,
  PROBLEM_RULE_LIMIT,
  PROBLEM_TITLE_LIMIT,
  validateProblemRuleText,
  validateProblemTitle,
  type ProblemKind,
  type ProblemView,
} from '../../../entities/problem/model/types'
import { Dialog } from '../../../shared/ui/dialog/Dialog'

export type ProblemFormValues = {
  kind: ProblemKind
  title: string
  ruleText: string
}

const kindOptions: ProblemKind[] = ['define', 'discuss']

type CreateProblemDialogProps = {
  problem?: ProblemView
  returnFocusRef?: RefObject<HTMLElement | null>
  onClose: () => void
  onSubmit: (values: ProblemFormValues) => void | Promise<void>
}

/** 发起或编辑问题的纯表单主体。 */
export function CreateProblemForm({ problem, onClose, onSubmit }: Omit<CreateProblemDialogProps, 'returnFocusRef'>) {
  const isEdit = Boolean(problem)
  const [kind, setKind] = useState<ProblemKind>(() => normalizeProblemKind(problem?.kind))
  const [title, setTitle] = useState(problem?.title ?? '')
  const [ruleText, setRuleText] = useState(problem?.ruleText ?? '')
  const [importingRule, setImportingRule] = useState(false)
  const [importError, setImportError] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const titleError = validateProblemTitle(title)
  const ruleError = validateProblemRuleText(ruleText)
  const titleLength = [...title.trim()].length
  const ruleLength = [...ruleText.trim()].length
  const canSubmit = Boolean(title.trim() && ruleText.trim() && !titleError && !ruleError && !saving && !importingRule)

  const importRule = async (file: File) => {
    setImportingRule(true)
    setImportError('')
    try {
      if (!/\.(md|markdown)$/i.test(file.name)) throw new Error('请选择 .md 或 .markdown 文件')
      const markdown = (await file.text()).trim()
      const invalid = validateProblemRuleText(markdown)
      if (!markdown || invalid) throw new Error(invalid || 'Markdown 文件没有内容')
      setRuleText(markdown)
    } catch (failure) {
      setImportError(failure instanceof Error ? failure.message : '无法读取 Markdown 文件')
    } finally {
      setImportingRule(false)
    }
  }

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSaving(true)
    setError('')
    try {
      await onSubmit({
        kind,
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
      className="mt-5 grid gap-3.5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void handleSubmit()
      }}
    >
      <fieldset className="contents" disabled={saving}>
        <div className="grid gap-1.5">
          <span className="text-sm font-medium text-ink">问题类型</span>
          <div className="grid grid-cols-2 gap-2.5">
            {kindOptions.map((option) => {
              const active = kind === option
              const meta = PROBLEM_KIND_META[option]
              return (
                <button
                  key={option}
                  type="button"
                  data-problem-kind-option={option}
                  data-active={active ? 'true' : undefined}
                  onClick={() => setKind(option)}
                  className={`flex cursor-pointer flex-col items-start gap-1 rounded-lg border px-3.5 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${
                    active
                      ? option === 'discuss'
                        ? 'border-adopt/60 bg-adopt/10 text-ink'
                        : 'border-signal/60 bg-signal-soft/60 text-ink'
                      : 'border-line bg-paper text-copy hover:border-signal/35'
                  }`}
                >
                  <span className="text-xs font-semibold text-ink">{meta.label}</span>
                  <span className="text-[11px] leading-4 text-muted">{meta.description}</span>
                </button>
              )
            })}
          </div>
        </div>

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
            readOnly={importingRule}
            value={ruleText}
            onChange={(event) => setRuleText(event.target.value)}
            placeholder={
              kind === 'discuss'
                ? '写明有效交流需满足的行动或讨论前提，挡住无关灌水。'
                : '写明有效回答需要满足什么条件、是否需要引用已有观点，以及怎样判断回答更好。'
            }
          />
          <label className="grid gap-1 text-xs text-muted">
            导入 Markdown 文件（替换当前规则）
            <input
              type="file"
              accept=".md,.markdown,text/markdown"
              disabled={importingRule}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void importRule(file)
              }}
            />
          </label>
          <p className="text-xs leading-5 text-muted">可用 Markdown 插入图片链接。AI 评审时会跳过图片。</p>
          {importError && <span className="text-xs text-coral">{importError}</span>}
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
      description="用 Markdown 写明规则。AI 会按这份规则评审本引文图内提交的回答。"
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
