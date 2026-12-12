import { Check, ChevronDown, ChevronUp, Footprints, Link2, Plus, Send, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createExpression,
  expressionKeys,
  generateExpression,
  readGraphExpressions,
  updateExpression,
} from '../../../entities/expression/api/expressions'
import type {
  CitationInput,
  ExpressionCitationStance,
  ExpressionDetailView,
  ExpressionMessageView,
  ExpressionView,
} from '../../../entities/expression/model/types'
import {
  readProfilePersonalActions,
} from '../../../entities/personal-action/api/personal-actions'
import type { Graph } from '../../../entities/graph/model/types'
import { PersonalActionEditorDialog } from '../../../features/personal-action/ui/PersonalActionEditorDialog'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { useToast } from '../../../shared/ui/toast/useToast'

type Props = {
  open: boolean
  graph: Graph
  currentUserUuid: string
  revising?: ExpressionDetailView | null
  onOpenChange: (open: boolean) => void
  onPublished?: (expr: ExpressionView) => void
}

/** 固定 AI 三前提推理工作台：选用个人行动库依据 + 引用本图他人表达 + 与固定 AI 连续对话生成或修改最终表达。 */
export function ExpressionComposerModal({
  open,
  graph,
  currentUserUuid,
  revising = null,
  onOpenChange,
  onPublished,
}: Props) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const [premisesOpen, setPremisesOpen] = useState(true)
  const [selectedActionUuids, setSelectedActionUuids] = useState<string[]>([])
  const [selectedCitations, setSelectedCitations] = useState<CitationInput[]>([])
  const [conversationUuid, setConversationUuid] = useState<string | undefined>(undefined)
  const [generationUuid, setGenerationUuid] = useState<string>('')
  const [messages, setMessages] = useState<ExpressionMessageView[]>([])
  const [draftTitle, setDraftTitle] = useState('')
  const [draftMarkdown, setDraftMarkdown] = useState('')
  const [draftModel, setDraftModel] = useState('')
  const [chatInput, setChatInput] = useState('')
  const [errorText, setErrorText] = useState('')
  const [quickActionOpen, setQuickActionOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    setPremisesOpen(true)
    setSelectedActionUuids(revising ? revising.evidenceActions.map((a) => a.uuid) : [])
    setSelectedCitations(
      revising
        ? revising.citations.map((c) => ({
          sourceExpressionUuid: c.sourceExpressionUuid,
          stance: c.stance,
          opinion: c.opinion,
        }))
        : [],
    )
    setConversationUuid(revising?.conversationUuid || undefined)
    setGenerationUuid('')
    setMessages(revising?.messages ?? [])
    setDraftTitle(revising?.title ?? '')
    setDraftMarkdown(revising?.markdown ?? '')
    setDraftModel(revising?.model ?? '')
    setChatInput('')
    setErrorText('')
  }, [open, revising])

  const myActionsQuery = useQuery({
    queryKey: ['personal-actions', 'composer-candidates', currentUserUuid] as const,
    queryFn: ({ signal }) => readProfilePersonalActions(currentUserUuid, { page: 1, pageSize: 50, signal }),
    enabled: open && Boolean(currentUserUuid),
  })

  const graphExprsQuery = useQuery({
    queryKey: ['expressions', 'composer-candidates', graph.uuid] as const,
    queryFn: ({ signal }) => readGraphExpressions(graph.uuid, { page: 1, pageSize: 50, sort: 'citations', signal }),
    enabled: open && Boolean(graph.uuid),
  })

  // 暂不考虑引用自己的表达，只展示本图内他人的表达供选择。
  const citableOthers = useMemo(
    () => (graphExprsQuery.data?.items ?? []).filter((e) => e.authorUuid !== currentUserUuid && e.uuid !== revising?.uuid),
    [graphExprsQuery.data?.items, currentUserUuid, revising?.uuid],
  )

  const toggleAction = (uuid: string) => {
    setSelectedActionUuids((curr) => (curr.includes(uuid) ? curr.filter((id) => id !== uuid) : [...curr, uuid]))
  }

  const toggleCitation = (sourceUuid: string) => {
    setSelectedCitations((curr) => {
      if (curr.some((c) => c.sourceExpressionUuid === sourceUuid)) {
        return curr.filter((c) => c.sourceExpressionUuid !== sourceUuid)
      }
      return [...curr, { sourceExpressionUuid: sourceUuid, stance: 'adopt', opinion: '' }]
    })
  }

  const updateCitation = (sourceUuid: string, patch: Partial<CitationInput>) => {
    setSelectedCitations((curr) => curr.map((c) => (c.sourceExpressionUuid === sourceUuid ? { ...c, ...patch } : c)))
  }

  const generateMutation = useMutation({
    mutationFn: () => generateExpression({
      graphUuid: graph.uuid,
      expressionUuid: revising?.uuid,
      conversationUuid,
      actionUuids: selectedActionUuids,
      citations: selectedCitations,
      message: chatInput.trim(),
    }),
    onSuccess: (res) => {
      setConversationUuid(res.conversationUuid)
      setGenerationUuid(res.generationUuid)
      setMessages(res.messages)
      setDraftTitle(res.title)
      setDraftMarkdown(res.markdown)
      setDraftModel(res.model)
      setChatInput('')
      setErrorText('')
      setPremisesOpen(false)
    },
    onError: (err) => {
      setErrorText(err instanceof Error ? err.message : '固定 AI 推理失败，请重试')
    },
  })

  const publishMutation = useMutation({
    mutationFn: async () => {
      if (!generationUuid) throw new Error('请先通过与 AI 对话生成新一版观点后再发布')
      if (revising) {
        return updateExpression({
          expressionUuid: revising.uuid,
          generationUuid,
          version: revising.version,
        })
      }
      return createExpression(generationUuid)
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: expressionKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['profiles'] })
      void queryClient.invalidateQueries({ queryKey: ['graphs'] })
      showToast({ message: revising ? '观点已更新' : '观点已发布' })
      onPublished?.(saved)
      onOpenChange(false)
    },
    onError: (err) => {
      setErrorText(err instanceof Error ? err.message : '保存失败，请重试')
    },
  })

  const handleSend = (event: React.FormEvent) => {
    event.preventDefault()
    if (!chatInput.trim()) return
    setErrorText('')
    generateMutation.mutate()
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        eyebrow={graph.title}
        title={revising ? '继续与固定 AI 对话修改观点' : '基于三前提与固定 AI 形成观点'}
        description="选择个人行动依据与本引文图他人引用，在引文图的规范提示词下与固定 AI 对话生成最终观点。"
        className="flex max-h-[90dvh] w-[min(100%-24px,1040px)] flex-col overflow-hidden p-5 sm:p-6"
      >
        <div className="mt-4 grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-hidden lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          {/* 左栏：三前提选择 + AI 推理对话 */}
          <div className="flex min-h-0 flex-col gap-3 overflow-hidden">
            <div className="rounded-lg border border-line bg-paper">
              <button
                type="button"
                onClick={() => setPremisesOpen((v) => !v)}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-medium text-ink"
              >
                <span className="inline-flex items-center gap-2">
                  <span>三个推理前提</span>
                  <span className="rounded bg-soft px-1.5 py-0.5 text-[11px] text-muted">
                    行动 {selectedActionUuids.length} · 他人引用 {selectedCitations.length}
                  </span>
                </span>
                {premisesOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {premisesOpen && (
                <div className="grid max-h-[260px] gap-3 overflow-y-auto border-t border-line/70 p-3.5 text-xs">
                  {/* 1. 图规范提示词 */}
                  <div>
                    <p className="font-medium text-muted">1. 引文图观点规范</p>
                    <p className="mt-1 rounded bg-soft/70 px-2.5 py-1.5 leading-5 text-copy">
                      {graph.expressionPrompt?.trim() || '遵循真实行动依据与他人引文边界，清晰推导并给出可核验结论。'}
                    </p>
                  </div>

                  {/* 2. 个人行动库选择 */}
                  <div>
                    <div className="flex items-center justify-between">
                      <p className="inline-flex items-center gap-1 font-medium text-muted">
                        <Footprints size={12} />
                        2. 选用我的行动依据（可跨引文图复用）
                      </p>
                      <button
                        type="button"
                        onClick={() => setQuickActionOpen(true)}
                        className="inline-flex items-center gap-0.5 font-medium text-signal hover:underline"
                      >
                        <Plus size={12} />
                        快捷记行动
                      </button>
                    </div>
                    <div className="mt-1.5 grid gap-1.5">
                      {(myActionsQuery.data?.items ?? []).length === 0 ? (
                        <p className="text-muted">行动库暂无记录，可点右侧快捷记一条，或直接纯引用他人观点。</p>
                      ) : (
                        (myActionsQuery.data?.items ?? []).map((act) => {
                          const checked = selectedActionUuids.includes(act.uuid)
                          return (
                            <button
                              key={act.uuid}
                              type="button"
                              onClick={() => toggleAction(act.uuid)}
                              className={`flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-left transition ${checked ? 'border-signal bg-signal-soft/60 text-ink' : 'border-line/70 bg-surface text-copy hover:border-line'}`}
                            >
                              <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border ${checked ? 'border-signal bg-signal text-white' : 'border-line bg-paper'}`}>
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

                  {/* 3. 本图他人观点引用（禁止自引） */}
                  <div>
                    <p className="inline-flex items-center gap-1 font-medium text-muted">
                      <Link2 size={12} />
                      3. 引用本引文图他人的观点（暂不含本人观点）
                    </p>
                    <div className="mt-1.5 grid gap-1.5">
                      {citableOthers.length === 0 ? (
                        <p className="text-muted">本引文图暂无其他作者的观点可引用。</p>
                      ) : (
                        citableOthers.map((other) => {
                          const picked = selectedCitations.find((c) => c.sourceExpressionUuid === other.uuid)
                          return (
                            <div key={other.uuid} className={`rounded-md border p-2 ${picked ? 'border-signal bg-signal-soft/40' : 'border-line/70 bg-surface'}`}>
                              <button
                                type="button"
                                onClick={() => toggleCitation(other.uuid)}
                                className="flex w-full items-start gap-2 text-left"
                              >
                                <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border ${picked ? 'border-signal bg-signal text-white' : 'border-line bg-paper'}`}>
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
                                      onClick={() => updateCitation(other.uuid, { stance: st })}
                                      className={`rounded-full border px-2 py-0.5 text-[11px] ${picked.stance === st ? 'border-signal bg-signal text-white' : 'border-line bg-paper text-muted'}`}
                                    >
                                      {st === 'adopt' ? '认可' : st === 'doubt' ? '质疑' : '反对'}
                                    </button>
                                  ))}
                                  <input
                                    type="text"
                                    value={picked.opinion ?? ''}
                                    onChange={(e) => updateCitation(other.uuid, { opinion: e.target.value })}
                                    placeholder="可选：补充一句引用理由"
                                    className="h-7 min-w-[160px] flex-1 rounded border border-line bg-paper px-2 text-xs text-ink outline-none focus:border-signal"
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

            {/* 对话记录 */}
            <div className="min-h-[180px] flex-1 overflow-y-auto rounded-lg border border-line bg-paper p-3">
              {messages.length === 0 ? (
                <p className="text-xs leading-6 text-muted">
                  在下方输入你的核心主张或追问方向，平台固定 AI 将基于上述三个前提与你对话并生成最终观点正文。
                </p>
              ) : (
                <div className="grid gap-2.5">
                  {messages.map((m) => (
                    <div
                      key={m.uuid}
                      className={`rounded-lg px-3 py-2 text-xs leading-6 ${m.speaker === 'user' ? 'ml-6 bg-soft text-ink' : 'mr-6 border border-signal/25 bg-signal-soft/50 text-ink'}`}
                    >
                      <div className="mb-0.5 text-[11px] font-medium text-muted">
                        {m.speaker === 'user' ? '你' : `固定 AI${draftModel ? ` (${draftModel})` : ''}`}
                      </div>
                      <MarkdownContent markdown={m.body} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 对话输入 */}
            <form onSubmit={handleSend} className="flex items-end gap-2">
              <textarea
                rows={2}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={messages.length === 0 ? '例如：结合我的两次实验，说明为什么火候和加水节奏比去皮更关键…' : '继续对话以微调结论、补充边界或改写观点…'}
                className="min-w-0 flex-1 resize-none rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-signal"
              />
              <button
                type="submit"
                disabled={generateMutation.isPending || !chatInput.trim()}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-signal px-3.5 text-xs font-medium text-white transition hover:opacity-90 disabled:opacity-50"
              >
                <Send size={13} />
                {generateMutation.isPending ? '推理中…' : '推理生成'}
              </button>
            </form>
            {errorText && <p className="text-xs text-coral">{errorText}</p>}
          </div>

          {/* 右栏：最终生成的观点正文预览 */}
          <div className="flex min-h-0 flex-col rounded-lg border border-line bg-paper p-4">
            <div className="flex items-center justify-between gap-2 border-b border-line/70 pb-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Sparkles size={14} className="text-signal" />
                最终对外展示的观点文本
              </span>
              {draftModel && <span className="text-[11px] text-muted">{draftModel}</span>}
            </div>
            <div className="mt-3 min-h-[200px] flex-1 overflow-y-auto">
              {draftMarkdown ? (
                <div>
                  {draftTitle && <h3 className="text-lg font-semibold leading-7 text-ink">{draftTitle}</h3>}
                  <div className="mt-3 text-sm leading-[1.85] text-copy">
                    <MarkdownContent markdown={draftMarkdown} />
                  </div>
                </div>
              ) : (
                <p className="text-xs leading-6 text-muted">
                  完成一轮推理对话后，这里将呈现最终生成的标题与观点正文；不满意可直接在左侧继续对话修改。
                </p>
              )}
            </div>
            <div className="mt-4 flex items-center justify-end gap-2.5 border-t border-line/70 pt-3">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="rounded-lg border border-line px-3.5 py-1.5 text-xs text-muted hover:text-ink"
              >
                取消
              </button>
              <button
                type="button"
                disabled={!generationUuid || publishMutation.isPending}
                onClick={() => publishMutation.mutate()}
                className="rounded-lg bg-signal px-4 py-1.5 text-xs font-medium text-white transition hover:opacity-90 disabled:opacity-50"
              >
                {publishMutation.isPending ? '保存中…' : (revising ? '确认更新观点' : '发布这条观点')}
              </button>
            </div>
          </div>
        </div>
      </Dialog>

      <PersonalActionEditorDialog
        open={quickActionOpen}
        onOpenChange={setQuickActionOpen}
        onSaved={(created) => {
          setSelectedActionUuids((curr) => (curr.includes(created.uuid) ? curr : [created.uuid, ...curr]))
        }}
      />
    </>
  )
}
