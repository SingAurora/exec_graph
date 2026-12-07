import { ArrowLeft, Check } from 'lucide-react'
import { useState, type SubmitEvent } from 'react'
import type { ActionNode } from '../../entities/action/model/types'
import { ACTION_CONTENT_LIMIT } from '../../entities/action/model/limits'
import type { AccountProfile } from '../../entities/profile/api/profiles'
import type { UserProfile } from '../../entities/profile/model/types'
import type { CreateActionInput } from '../../features/action/api/commands'
import { getNodeCode } from '../../entities/action/lib/node-code'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'

/** 直接创建行动节点：空图创建唯一开始节点，非空图必选任意已有节点接续；表达和引用在发布后生成。 */
export function NodeComposer({ graphUuid, parent, actions, users = [], profile, onBack, onConfirm }: {
  graphUuid: string
  parent?: ActionNode
  actions: ActionNode[]
  users?: UserProfile[]
  profile: AccountProfile
  onBack: () => void
  onConfirm: (input: CreateActionInput) => Promise<boolean>
}) {
  void profile
  const requiresParent = actions.length > 0
  const [selectedParentUuid, setSelectedParentUuid] = useState(parent?.uuid ?? '')
  const [markdown, setMarkdown] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState('')

  const usersById = new Map(users.map((user) => [user.uuid, user]))
  const parentOptions = [...actions].sort((a, b) => b.number - a.number)
  const selectedParent = actions.find((item) => item.uuid === selectedParentUuid)
  const count = [...markdown].length
  const valid = markdown.trim().length > 0
    && count <= ACTION_CONTENT_LIMIT
    && (!requiresParent || Boolean(selectedParent && selectedParent.version))

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!valid || publishing) return
    setPublishing(true); setError('')
    try {
      const ok = await onConfirm({
        graphUuid,
        parentUuid: selectedParent?.uuid,
        parentVersion: selectedParent?.version,
        actionMarkdown: markdown.trim(),
      })
      if (!ok) setError('节点状态已变化，请刷新后重试')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '发布失败，请重试')
    } finally { setPublishing(false) }
  }

  return (
    <section className="mx-auto w-full max-w-[860px] px-4 pb-16 pt-7 max-[700px]:px-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button className="quiet-button" type="button" onClick={onBack}><ArrowLeft size={15} />返回</button>
        <span className="text-xs text-muted">
          {!requiresParent ? '创建开始节点' : selectedParent ? `接续节点 ${getNodeCode(selectedParent)}` : '请选择接续节点'}
        </span>
      </div>
      <header className="mt-5 border-b border-line pb-5">
        <h1 className="text-xl font-semibold tracking-[-.02em]">创建新节点</h1>
        <p className="mt-2 text-sm leading-6 text-muted">行动是你实际做了什么的记录，不需要先和 AI 对话。需要整理观点并引用他人表达时，发布后在节点里通过 AI 生成表达。</p>
      </header>

      <form className="mt-6 grid gap-7" onSubmit={submit}>
        {requiresParent && (
          <section className="grid gap-2">
            <label className="text-sm font-medium text-ink" htmlFor="node-parent">接续节点</label>
            <select
              id="node-parent"
              className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-signal"
              value={selectedParentUuid}
              onChange={(event) => setSelectedParentUuid(event.target.value)}
            >
              <option value="">请选择接续在哪个已有节点后面</option>
              {parentOptions.map((item) => {
                const authorName = usersById.get(item.authorUuid)?.name ?? item.author?.name ?? item.authorUuid
                const summaryRaw = getMarkdownSummary(item.objectiveMarkdown ?? item.markdown) || item.title || '行动'
                const summaryChars = [...summaryRaw]
                const summary = summaryChars.length > 36 ? `${summaryChars.slice(0, 36).join('')}…` : summaryRaw
                return (
                  <option key={item.uuid} value={item.uuid}>
                    节点 {getNodeCode(item)} · {authorName} · {summary}
                  </option>
                )
              })}
            </select>
            <p className="text-xs leading-5 text-muted">可以从任意已有节点后继续接力或分叉推进。</p>
          </section>
        )}

        <section className="grid gap-2">
          <label className="flex items-baseline justify-between gap-3 text-sm font-medium" htmlFor="node-action">
            行动
            <span className={`text-[11px] font-normal tabular-nums ${count > ACTION_CONTENT_LIMIT ? 'text-coral' : 'text-muted'}`}>{count}/{ACTION_CONTENT_LIMIT}</span>
          </label>
          <textarea id="node-action" className="min-h-[220px] w-full resize-y rounded-lg border border-line bg-surface px-4 py-3 text-sm leading-7 text-ink outline-none focus:border-signal" value={markdown} onChange={(event) => setMarkdown(event.target.value)} placeholder="写下你实际做了什么、结果如何、当时怎么想。行动不为空就可以发布。" maxLength={ACTION_CONTENT_LIMIT} />
        </section>

        <section className="rounded-lg bg-soft px-4 py-3 text-xs leading-5 text-muted">
          表达和引用都放在发布后的「表达」环节：需要时可在节点里通过 AI 整理你的表达，并选择引用其他人的表达。
        </section>

        {error && <p className="text-sm text-coral">{error}</p>}
        <div className="flex justify-end"><button className="primary-button" type="submit" disabled={!valid || publishing}>{publishing ? '发布中…' : <><Check size={15} />发布节点</>}</button></div>
      </form>
    </section>
  )
}
