import { ArrowLeft, Check, Link2, Plus, Trash2 } from 'lucide-react'
import { useState, type SubmitEvent } from 'react'
import type { ActionNode } from '../../entities/action/model/types'
import { ACTION_CONTENT_LIMIT } from '../../entities/action/model/limits'
import type { AccountProfile } from '../../entities/profile/api/profiles'
import type { CreateActionInput, CitationInput } from '../../features/action/api/commands'
import { getNodeCode } from '../../entities/action/lib/node-code'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'

type DraftCitation = CitationInput & { source: ActionNode }

/** 直接创建节点：行动和引用由用户填写，表达留空或稍后用 AI 生成。 */
export function NodeComposer({ graphUuid, parent, actions, profile, onBack, onConfirm }: {
  graphUuid: string
  parent?: ActionNode
  actions: ActionNode[]
  profile: AccountProfile
  onBack: () => void
  onConfirm: (input: CreateActionInput) => Promise<boolean>
}) {
  const [markdown, setMarkdown] = useState('')
  const [citations, setCitations] = useState<DraftCitation[]>([])
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState('')
  const [selectedSource, setSelectedSource] = useState('')

  const candidates = actions.filter((node) => node.authorUuid !== profile.uuid
    && Boolean(node.expressionMarkdown?.trim())
    && node.expressionStatus !== 'draft' && node.expressionStatus !== 'pending'
    && !citations.some((citation) => citation.sourceUuid === node.uuid))
  const count = [...markdown].length
  const valid = markdown.trim().length > 0 && count <= ACTION_CONTENT_LIMIT && citations.every((citation) =>
    citation.stance === 'adopt' || Boolean(citation.opinion?.trim()))

  const addCitation = (sourceUuid: string) => {
    const node = actions.find((item) => item.uuid === sourceUuid)
    if (!node || !node.version) return
    setCitations((current) => [...current, { sourceUuid: node.uuid, version: node.version!, source: node, stance: 'adopt', opinion: '' }])
    setSelectedSource('')
  }
  const changeCitation = (sourceUuid: string, patch: Partial<CitationInput>) => {
    setCitations((current) => current.map((citation) => citation.sourceUuid === sourceUuid ? { ...citation, ...patch } : citation))
  }
  const removeCitation = (sourceUuid: string) => setCitations((current) => current.filter((citation) => citation.sourceUuid !== sourceUuid))

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!valid || publishing) return
    setPublishing(true); setError('')
    try {
      const ok = await onConfirm({
        graphUuid,
        parentUuid: parent?.uuid,
        parentVersion: parent?.version,
        actionMarkdown: markdown.trim(),
        citations: citations.map(({ sourceUuid, version, stance, opinion }) => ({ sourceUuid, version, stance, opinion: opinion?.trim() || undefined })),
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
        <span className="text-xs text-muted">{parent ? `接续节点 ${getNodeCode(parent)}` : '创建独立节点'}</span>
      </div>
      <header className="mt-5 border-b border-line pb-5">
        <h1 className="text-xl font-semibold tracking-[-.02em]">创建新节点</h1>
        <p className="mt-2 text-sm leading-6 text-muted">行动由你直接写，不需要先和 AI 对话。引用可选，表达可以留空；发布后可在节点里用 AI 生成表达。</p>
      </header>

      <form className="mt-6 grid gap-7" onSubmit={submit}>
        <section className="grid gap-2">
          <label className="flex items-baseline justify-between gap-3 text-sm font-medium" htmlFor="node-action">
            行动
            <span className={`text-[11px] font-normal tabular-nums ${count > ACTION_CONTENT_LIMIT ? 'text-coral' : 'text-muted'}`}>{count}/{ACTION_CONTENT_LIMIT}</span>
          </label>
          <textarea id="node-action" className="min-h-[220px] w-full resize-y rounded-lg border border-line bg-surface px-4 py-3 text-sm leading-7 text-ink outline-none focus:border-signal" value={markdown} onChange={(event) => setMarkdown(event.target.value)} placeholder="写下你实际做了什么、结果如何、当时怎么想。行动不为空就可以发布。" maxLength={ACTION_CONTENT_LIMIT} />
        </section>

        <section className="grid gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="flex items-center gap-2 text-sm font-medium"><Link2 size={15} />引用其他人的表达 <span className="text-xs font-normal text-muted">可选</span></h2>
            <span className="text-xs text-muted">{citations.length} 条</span>
          </div>
          <p className="text-xs leading-5 text-muted">引用用于和其他人的表达建立联系；表达本身不会继承。存疑或不采纳时必须写观点。</p>
          {citations.map((citation) => <div className="grid gap-2 rounded-lg border border-line bg-surface p-3" key={citation.sourceUuid}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted">{getNodeCode(citation.source)} · {citation.source.expressionTitle || getMarkdownSummary(citation.source.expressionMarkdown ?? '') || '表达'}</span>
              <div className="flex items-center gap-2">
                <select className="rounded border border-line bg-paper px-2 py-1 text-xs" value={citation.stance} onChange={(event) => changeCitation(citation.sourceUuid, { stance: event.target.value as CitationInput['stance'], opinion: event.target.value === 'adopt' ? citation.opinion : citation.opinion })} title="引用态度">
                  <option value="adopt">采纳</option><option value="doubt">存疑</option><option value="reject">不采纳</option>
                </select>
                <button className="icon-button" type="button" onClick={() => removeCitation(citation.sourceUuid)} title="移除引用"><Trash2 size={15} /></button>
              </div>
            </div>
            <textarea className="min-h-16 rounded border border-line bg-paper px-2 py-1.5 text-xs leading-5" maxLength={500} value={citation.opinion ?? ''} placeholder={citation.stance === 'adopt' ? '写一段对这条表达的观点（可选）' : '说明存疑或不采纳的观点'} onChange={(event) => changeCitation(citation.sourceUuid, { opinion: event.target.value })} title="引用观点" />
          </div>)}
          {candidates.length > 0 && <div className="flex flex-wrap items-center gap-2">
            <select className="min-w-0 flex-1 rounded border border-line bg-surface px-2 py-2 text-xs" value={selectedSource} onChange={(event) => addCitation(event.target.value)} title="添加引用">
              <option value="">选择其他人的表达</option>
              {candidates.map((node) => <option key={node.uuid} value={node.uuid}>{getNodeCode(node)} · {node.expressionTitle || getMarkdownSummary(node.expressionMarkdown ?? '')}</option>)}
            </select>
            <span className="inline-flex items-center gap-1 text-xs text-muted"><Plus size={14} />添加</span>
          </div>}
          {candidates.length === 0 && <p className="text-xs text-muted">当前没有可引用的其他人的表达。</p>}
        </section>

        <section className="rounded-lg bg-soft px-4 py-3 text-xs leading-5 text-muted">
          表达可以留空。发布后打开节点，点击“生成表达”，AI 会基于当前分支你发出的行动和本节点的引用观点来生成。
        </section>

        {error && <p className="text-sm text-coral">{error}</p>}
        <div className="flex justify-end"><button className="primary-button" type="submit" disabled={!valid || publishing}>{publishing ? '发布中…' : <><Check size={15} />发布节点</>}</button></div>
      </form>
    </section>
  )
}
