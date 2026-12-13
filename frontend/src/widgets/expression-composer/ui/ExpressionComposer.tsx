import { Check, Send, Sparkles, Waypoints } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createExpression,
  expressionKeys,
  generateExpression,
  readExpressionDetail,
  readGraphExpressions,
  updateExpression,
} from '../../../entities/expression/api/expressions'
import {
  EXPRESSION_CHAT_MESSAGE_LIMIT,
  EXPRESSION_MARKDOWN_LIMIT,
  EXPRESSION_TITLE_LIMIT,
} from '../../../entities/expression/model/limits'
import type {
  CitationInput,
  ExpressionMessageView,
  ExpressionView,
} from '../../../entities/expression/model/types'
import { readProfilePersonalActions } from '../../../entities/personal-action/api/personal-actions'
import type { Graph } from '../../../entities/graph/model/types'
import { PersonalActionEditorDialog } from '../../../features/personal-action/ui/PersonalActionEditorDialog'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { BackButton } from '../../../shared/ui/navigation/BackButton'
import { useToast } from '../../../shared/ui/toast/useToast'
import { ExpressionComposerPremises } from './ExpressionComposerPremises'

type Props = {
  graph: Graph
  currentUserUuid: string
  expressionUuid?: string
  onBack: () => void
  onPublished: (expr: ExpressionView) => void
}

/** 独立整页「写观点 / 修改观点」工作台：左栏三前提 + AI 推理对话，右栏最终观点全文预览。 */
export function ExpressionComposer({
  graph,
  currentUserUuid,
  expressionUuid,
  onBack,
  onPublished,
}: Props) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const hydratedRef = useRef<string | undefined>(undefined)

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

  const revisingQuery = useQuery({
    queryKey: expressionKeys.detail(expressionUuid ?? ''),
    queryFn: ({ signal }) => readExpressionDetail(expressionUuid!, signal),
    enabled: Boolean(expressionUuid),
  })
  const revising = expressionUuid ? (revisingQuery.data ?? null) : null

  useEffect(() => {
    if (!revising || hydratedRef.current === revising.uuid) return
    hydratedRef.current = revising.uuid
    setSelectedActionUuids(revising.evidenceActions.map((a) => a.uuid))
    setSelectedCitations(
      revising.citations.map((c) => ({
        sourceExpressionUuid: c.sourceExpressionUuid,
        stance: c.stance,
        opinion: c.opinion,
      })),
    )
    setConversationUuid(revising.conversationUuid || undefined)
    setMessages(revising.messages)
    setDraftTitle(revising.title)
    setDraftMarkdown(revising.markdown)
    setDraftModel(revising.model)
  }, [revising])

  const myActionsQuery = useQuery({
    queryKey: ['personal-actions', 'composer-candidates', currentUserUuid] as const,
    queryFn: ({ signal }) => readProfilePersonalActions(currentUserUuid, { page: 1, pageSize: 50, signal }),
    enabled: Boolean(currentUserUuid),
  })

  const graphExprsQuery = useQuery({
    queryKey: ['expressions', 'composer-candidates', graph.uuid] as const,
    queryFn: ({ signal }) => readGraphExpressions(graph.uuid, { page: 1, pageSize: 50, sort: 'citations', signal }),
    enabled: Boolean(graph.uuid),
  })

  // 暂不考虑引用自己的观点，只展示本引文图内他人的观点供选择。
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
      onPublished(saved)
    },
    onError: (err) => {
      setErrorText(err instanceof Error ? err.message : '保存失败，请重试')
    },
  })

  const trimmedChat = chatInput.trim()
  const chatLength = [...trimmedChat].length
  const chatOverLimit = chatLength > EXPRESSION_CHAT_MESSAGE_LIMIT
  const draftTitleLength = [...draftTitle.trim()].length
  const draftMarkdownLength = [...draftMarkdown.trim()].length
  const draftOverLimit = draftTitleLength > EXPRESSION_TITLE_LIMIT || draftMarkdownLength > EXPRESSION_MARKDOWN_LIMIT

  const handleSend = (event: React.FormEvent) => {
    event.preventDefault()
    if (!trimmedChat || chatOverLimit || generateMutation.isPending) return
    setErrorText('')
    generateMutation.mutate()
  }

  if (expressionUuid && revisingQuery.isLoading) {
    return (
      <section className="w-full pt-4">
        <ListSkeleton rows={4} />
      </section>
    )
  }

  return (
    <section className="flex h-full min-h-0 w-full flex-col overflow-y-clip max-[1000px]:h-auto max-[1000px]:overflow-visible">
      <header className="flex min-h-[66px] shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line">
        <div className="relative flex min-w-0 flex-wrap items-center gap-3">
          <div className="absolute right-full top-1/2 mr-2.5 flex -translate-y-1/2">
            <BackButton label="返回引文图" onBack={onBack} />
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            {expressionUuid ? '修改观点' : '写观点'}
          </h1>
          <span className="inline-flex max-w-[320px] items-center gap-1.5 rounded-full bg-soft px-2.5 py-1 text-xs text-muted">
            <Waypoints size={12} className="shrink-0" />
            <span className="truncate">{graph.title}</span>
          </span>
        </div>
        <button
          type="button"
          disabled={!generationUuid || draftOverLimit || publishMutation.isPending}
          onClick={() => publishMutation.mutate()}
          className="primary-button"
        >
          <Check size={15} />
          {publishMutation.isPending ? '保存中…' : (expressionUuid ? '确认更新观点' : '发布这条观点')}
        </button>
      </header>

      <div className="mt-4 grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-hidden lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] max-[1000px]:overflow-visible">
        {/* 左栏：三前提选择 + AI 推理对话 */}
        <div className="flex min-h-0 flex-col gap-3 overflow-hidden max-[1000px]:overflow-visible">
          <ExpressionComposerPremises
            open={premisesOpen}
            onToggleOpen={() => setPremisesOpen((v) => !v)}
            expressionPrompt={graph.expressionPrompt}
            myActions={myActionsQuery.data?.items ?? []}
            citableOthers={citableOthers}
            selectedActionUuids={selectedActionUuids}
            selectedCitations={selectedCitations}
            onToggleAction={toggleAction}
            onOpenQuickAction={() => setQuickActionOpen(true)}
            onToggleCitation={toggleCitation}
            onUpdateCitation={updateCitation}
          />

          <div className="min-h-[220px] flex-1 overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface p-4">
            {messages.length === 0 ? (
              <p className="text-xs leading-6 text-muted">
                在下方输入你的核心主张或追问方向，平台固定 AI 将基于上述三个前提与你对话并生成最终观点正文。
              </p>
            ) : (
              <div className="grid gap-3">
                {messages.map((m) => (
                  <div
                    key={m.uuid}
                    className={`rounded-xl px-3.5 py-2.5 text-xs leading-6 ${m.speaker === 'user' ? 'ml-8 bg-soft text-ink' : 'mr-8 border border-signal/25 bg-signal-soft/50 text-ink'}`}
                  >
                    <div className="mb-1 text-[11px] font-medium text-muted">
                      {m.speaker === 'user' ? '你' : `固定 AI${draftModel ? ` (${draftModel})` : ''}`}
                    </div>
                    <MarkdownContent markdown={m.body} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleSend} className="flex shrink-0 items-end gap-2.5">
            <textarea
              rows={3}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault()
                  if (trimmedChat && !chatOverLimit && !generateMutation.isPending) {
                    setErrorText('')
                    generateMutation.mutate()
                  }
                }
              }}
              placeholder={messages.length === 0 ? '例如：结合我的两次实验，说明为什么火候和加水节奏比去皮更关键…（⌘/Ctrl + Enter 发送）' : '继续对话以微调结论、补充边界或改写观点…'}
              className="min-w-0 flex-1 resize-none rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm leading-6 text-ink outline-none focus:border-signal"
            />
            <button
              type="submit"
              disabled={generateMutation.isPending || !trimmedChat || chatOverLimit}
              className="primary-button h-10 shrink-0"
            >
              <Send size={14} />
              {generateMutation.isPending ? '推理中…' : '推理生成'}
            </button>
          </form>
          {chatOverLimit && (
            <p className="shrink-0 text-xs text-coral">
              单次输入不能超过 {EXPRESSION_CHAT_MESSAGE_LIMIT} 字（当前 {chatLength} 字）
            </p>
          )}
          {errorText && <p className="shrink-0 text-xs text-coral">{errorText}</p>}
        </div>

        {/* 右栏：最终对外展示的观点全文预览 */}
        <div className="flex min-h-[280px] flex-col overflow-hidden rounded-xl border border-line bg-surface p-5">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/70 pb-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Sparkles size={14} className="text-signal" />
              最终对外展示的观点文本
            </span>
            <div className="flex items-center gap-2.5 text-[11px] tabular-nums">
              {draftMarkdownLength > 0 && (
                <span className={draftMarkdownLength > EXPRESSION_MARKDOWN_LIMIT ? 'font-medium text-coral' : 'text-muted'}>
                  {draftMarkdownLength}/{EXPRESSION_MARKDOWN_LIMIT}
                </span>
              )}
              {draftModel && <span className="text-muted">{draftModel}</span>}
            </div>
          </div>
          <div className="mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
            {draftMarkdown ? (
              <div>
                {draftTitle && <h2 className="text-xl font-semibold leading-snug tracking-[-.02em] text-ink">{draftTitle}</h2>}
                <div className="mt-4 text-[15px] leading-[1.9] text-copy">
                  <MarkdownContent markdown={draftMarkdown} />
                </div>
              </div>
            ) : (
              <p className="text-xs leading-6 text-muted">
                完成一轮推理对话后，这里将呈现最终生成的标题与观点正文；不满意可直接在左侧继续对话修改。
              </p>
            )}
          </div>
          <p className="mt-3 shrink-0 border-t border-line/70 pt-3 text-[11px] leading-5 text-muted">
            {generationUuid ? '本轮推理结果已就绪，点击右上角按钮即可发布。' : '通过左侧对话生成新一版观点后，右上角发布按钮将启用。'}
          </p>
        </div>
      </div>

      <PersonalActionEditorDialog
        open={quickActionOpen}
        onOpenChange={setQuickActionOpen}
        onSaved={(created) => {
          setSelectedActionUuids((curr) => (curr.includes(created.uuid) ? curr : [created.uuid, ...curr]))
        }}
      />
    </section>
  )
}
