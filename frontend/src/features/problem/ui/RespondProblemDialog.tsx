import { ArrowRight, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { getNodeCode } from '../../../entities/action/lib/node-code'
import type { ActionNode } from '../../../entities/action/model/types'
import type { ProblemView } from '../../../entities/problem/model/types'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { Dialog } from '../../../shared/ui/dialog/Dialog'

type RespondMode = 'new-action' | 'existing-node'

type RespondProblemDialogProps = {
  problem: ProblemView
  actions: ActionNode[]
  currentUserUuid: string
  submitting?: boolean
  onClose: () => void
  onStartNewAction: (parentUuid?: string) => void
  onSubmitExistingNode: (nodeUuid: string) => void | Promise<void>
}

/** 回应问题弹窗内部的双入口主体。 */
export function RespondProblemBody({
  problem,
  actions,
  currentUserUuid,
  submitting = false,
  onClose,
  onStartNewAction,
  onSubmitExistingNode,
}: RespondProblemDialogProps) {
  const defaultParentUuid = actions[actions.length - 1]?.uuid || ''
  const [mode, setMode] = useState<RespondMode>('new-action')
  const [parentUuid, setParentUuid] = useState(defaultParentUuid)
  const myExpressionNodes = actions.filter(
    (item) => item.authorUuid === currentUserUuid && Boolean(item.expressionMarkdown?.trim()),
  )
  return (
    <div className="mt-4 grid gap-4">
      <div className="grid grid-cols-2 gap-2 rounded-lg border border-line bg-paper p-1">
        <button
          type="button"
          data-active={mode === 'new-action' ? 'true' : undefined}
          onClick={() => setMode('new-action')}
          className="rounded-md px-3 py-2 text-xs font-medium text-muted transition data-[active=true]:bg-surface data-[active=true]:text-signal data-[active=true]:shadow-xs"
        >
          新建行动并生成观点
        </button>
        <button
          type="button"
          data-active={mode === 'existing-node' ? 'true' : undefined}
          onClick={() => setMode('existing-node')}
          className="rounded-md px-3 py-2 text-xs font-medium text-muted transition data-[active=true]:bg-surface data-[active=true]:text-signal data-[active=true]:shadow-xs"
        >
          选择本引文图已有观点（{myExpressionNodes.length}）
        </button>
      </div>

      {mode === 'new-action' ? (
        <div className="grid gap-3">
          {actions.length > 0 ? (
            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-ink" htmlFor="respond-parent-select">
                选择接续哪一条行动
              </label>
              <select
                id="respond-parent-select"
                className="form-input text-sm"
                value={parentUuid}
                onChange={(event) => setParentUuid(event.target.value)}
              >
                {actions.map((item) => (
                  <option key={item.uuid} value={item.uuid}>
                    节点 {getNodeCode(item)} · {item.expressionTitle || getMarkdownSummary(item.objectiveMarkdown ?? item.markdown) || '行动'}
                  </option>
                ))}
              </select>
              <p className="text-xs leading-5 text-muted">
                保存行动后会进入生成观点页面。发布观点后，AI 将按问题规则评审。
              </p>
            </div>
          ) : (
            <p className="rounded-lg bg-soft/75 px-3.5 py-3 text-xs leading-5 text-muted">
              当前引文图尚无节点，将为你创建起始行动。记录行动并生成观点后会自动提交本题第 1 次评审。
            </p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button className="quiet-button" type="button" onClick={onClose}>取消</button>
            <button
              className="primary-button"
              type="button"
              onClick={() => onStartNewAction(actions.length > 0 ? parentUuid : undefined)}
            >
              <ArrowRight size={15} />
              下一步：填写行动
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-2.5">
          {myExpressionNodes.length === 0 ? (
            <p className="rounded-lg bg-soft/75 px-3.5 py-4 text-center text-xs leading-6 text-muted">
              你在本引文图还没有已发布的观点节点，请切换到「新建行动并生成观点」。
            </p>
          ) : (
            myExpressionNodes.map((node) => {
              const attachedProblem = node.problem
              const isAttachedToCurrent = attachedProblem?.uuid === problem.uuid
              const summary = node.expressionTitle || getMarkdownSummary(node.expressionMarkdown ?? '') || `节点 ${getNodeCode(node)}`
              return (
                <div
                  key={node.uuid}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-paper px-3.5 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="font-medium text-ink">节点 {getNodeCode(node)}</span>
                      {attachedProblem && (
                        <span className="truncate text-muted">
                          {isAttachedToCurrent ? '已回应本问题' : `已关联：# ${attachedProblem.title}`}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-sm font-medium text-ink">{summary}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {attachedProblem ? (
                      <span className="text-xs text-muted">
                        {isAttachedToCurrent ? '已提交' : '每条观点最多关联一个问题'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="primary-button"
                        disabled={submitting}
                        onClick={() => {
                          void onSubmitExistingNode(node.uuid)
                        }}
                      >
                        <Sparkles size={14} />
                        {submitting ? 'AI 评审中…' : '提交评审'}
                      </button>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}

/** 点击「回应此问题」弹窗：支持新建行动推进或从自己在本图已有含表达节点直接提交评审。 */
export function RespondProblemDialog(props: RespondProblemDialogProps) {
  const { submitting = false, onClose } = props

  return (
    <Dialog
      open
      title="回应此问题"
      description="AI 将按问题的 Markdown 规则检查所选观点和实际提交的引用。"
      className="max-h-[min(84dvh,680px)] w-[min(calc(100%-32px),560px)] overflow-y-auto rounded-lg p-[26px]"
      onOpenChange={(open) => {
        if (!open && !submitting) onClose()
      }}
    >
      <RespondProblemBody {...props} />
    </Dialog>
  )
}
