import { BookOpen, Check, Lightbulb, Link2, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { DraftScope } from '../../../entities/draft/api/drafts'
import {
  createExpression,
  expressionKeys,
  generateExpression,
  readExpressionDetail,
  updateExpression,
} from '../../../entities/expression/api/expressions'
import {
  EXPRESSION_CHAT_MESSAGE_LIMIT,
  SELF_CITATION_FIXED_OPINION,
} from '../../../entities/expression/model/limits'
import type {
  EvidenceActionView,
  ExpressionCitationView,
  ExpressionMessageView,
  ExpressionView,
} from '../../../entities/expression/model/types'
import type { Graph } from '../../../entities/graph/model/types'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { LocalDraftControls } from '../../../shared/ui/LocalDraftControls'
import { BackButton } from '../../../shared/ui/navigation/BackButton'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { useToast } from '../../../shared/ui/toast/useToast'
import {
  EXPRESSION_DRAFT_SCHEMA_VERSION,
  hasExpressionDraftContent,
  mergeResolvedDraftCitations,
  type ExpressionCloudDraftPayload,
} from '../lib/expressionDraft'
import {
  buildRelationsSnapshotKey,
  getExpressionPublishBlockers,
} from '../lib/publishReadiness'
import { useExpressionCloudDraft } from '../model/useExpressionCloudDraft'
import { ExpressionActionPickerDialog } from './ExpressionActionPickerDialog'
import {
  ExpressionCitationPickerDialog,
  type SelectedCitationItem,
} from './ExpressionCitationPickerDialog'
import { ExpressionComposerChatTab, type ProblemRuleStatus } from './ExpressionComposerChatTab'
import { ExpressionComposerGuideTab } from './ExpressionComposerGuideTab'
import { ExpressionComposerPreviewTab } from './ExpressionComposerPreviewTab'
import { ExpressionComposerRelationsTab } from './ExpressionComposerRelationsTab'
import {
  ExpressionProblemPickerDialog,
  type SelectedProblemItem,
} from './ExpressionProblemPickerDialog'
import { PublishReadinessIndicator } from './PublishReadinessIndicator'

export type ComposerTab = 'chat' | 'relations' | 'preview' | 'guide'

type Props = {
  graph: Graph
  currentUserUuid: string
  expressionUuid?: string
  initialTab?: ComposerTab
  onBack: () => void
  onPublished: (expr: ExpressionView) => void
}

function toSelectedCitation(c: ExpressionCitationView, currentUserUuid: string): SelectedCitationItem {
  const isSelf = Boolean(currentUserUuid && c.sourceAuthor?.uuid === currentUserUuid)
  return {
    sourceExpressionUuid: c.sourceExpressionUuid,
    stance: isSelf ? 'adopt' : c.stance,
    opinion: isSelf ? SELF_CITATION_FIXED_OPINION : c.opinion,
    sourceTitle: c.sourceTitle || '观点',
    sourceSummary: c.sourceMarkdownExcerpt ?? '',
    sourceMarkdown: c.sourceMarkdownExcerpt ?? '',
    sourceAuthorName: c.sourceAuthor?.name ?? '',
    isSelf,
  }
}

/** 独立整页「写观点 / 修改观点」工作台：全宽单卡片 4 Tab 布局（AI 对话 / 关联 / 观点 / 观点规范）。 */
export function ExpressionComposer({
  graph,
  currentUserUuid,
  expressionUuid,
  initialTab = 'chat',
  onBack,
  onPublished,
}: Props) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const revisingQuery = useQuery({
    queryKey: expressionKeys.detail(expressionUuid ?? ''),
    queryFn: ({ signal }) => readExpressionDetail(expressionUuid!, signal),
    enabled: Boolean(expressionUuid),
  })
  const revising = expressionUuid ? (revisingQuery.data ?? null) : null

  const hydratedRef = useRef<string | undefined>(revising?.uuid)

  const [activeTab, setActiveTab] = useState<ComposerTab>(initialTab)
  const [selectedProblem, setSelectedProblem] = useState<SelectedProblemItem | null>(() => (
    revising?.problem
      ? {
          uuid: revising.problem.uuid,
          kind: revising.problem.kind,
          title: revising.problem.title,
          ruleText: revising.problem.ruleText ?? '',
        }
      : null
  ))
  const [selectedActions, setSelectedActions] = useState<EvidenceActionView[]>(
    () => revising?.evidenceActions ?? [],
  )
  const [selectedCitations, setSelectedCitations] = useState<SelectedCitationItem[]>(
    () => revising?.citations.map((c) => toSelectedCitation(c, currentUserUuid)) ?? [],
  )
  const [conversationUuid, setConversationUuid] = useState<string | undefined>(
    () => revising?.conversationUuid || undefined,
  )
  const [generationUuid, setGenerationUuid] = useState<string>('')
  const [generatedProblemUuid, setGeneratedProblemUuid] = useState<string>('')
  const [generatedRelationsKey, setGeneratedRelationsKey] = useState<string>('')
  const [problemRuleSatisfied, setProblemRuleSatisfied] = useState<boolean>(true)
  const [problemRuleFeedback, setProblemRuleFeedback] = useState<string>('')
  const [graphPromptFeedback, setGraphPromptFeedback] = useState<string>('')
  const [messages, setMessages] = useState<ExpressionMessageView[]>(() => revising?.messages ?? [])
  const [draftTitle, setDraftTitle] = useState(() => revising?.title ?? '')
  const [draftMarkdown, setDraftMarkdown] = useState(() => revising?.markdown ?? '')
  const [draftModel, setDraftModel] = useState(() => revising?.model ?? '')
  const [chatInput, setChatInput] = useState('')
  const [pendingUserMessage, setPendingUserMessage] = useState('')
  const [chatFocusSeq, setChatFocusSeq] = useState(0)
  const [errorText, setErrorText] = useState('')
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false)
  const [problemPickerOpen, setProblemPickerOpen] = useState(false)
  const [actionPickerOpen, setActionPickerOpen] = useState(false)
  const [citationPickerOpen, setCitationPickerOpen] = useState(false)

  useEffect(() => {
    if (!revising || hydratedRef.current === revising.uuid) return
    hydratedRef.current = revising.uuid
    setSelectedProblem(
      revising.problem
        ? {
            uuid: revising.problem.uuid,
            kind: revising.problem.kind,
            title: revising.problem.title,
            ruleText: revising.problem.ruleText ?? '',
          }
        : null,
    )
    setSelectedActions(revising.evidenceActions)
    setSelectedCitations(revising.citations.map((c) => toSelectedCitation(c, currentUserUuid)))
    setConversationUuid(revising.conversationUuid || undefined)
    setMessages(revising.messages)
    setDraftTitle(revising.title)
    setDraftMarkdown(revising.markdown)
    setDraftModel(revising.model)
  }, [revising, currentUserUuid])

  const removeAction = (uuid: string) => {
    setSelectedActions((curr) => curr.filter((a) => a.uuid !== uuid))
  }

  const removeCitation = (sourceUuid: string) => {
    setSelectedCitations((curr) => curr.filter((c) => c.sourceExpressionUuid !== sourceUuid))
  }

  const generateMutation = useMutation({
    mutationFn: ({ message }: { message: string; relationsKey: string }) => generateExpression({
      graphUuid: graph.uuid,
      expressionUuid: revising?.uuid,
      conversationUuid,
      actionUuids: selectedActions.map((a) => a.uuid),
      citations: selectedCitations.map(({ sourceExpressionUuid, stance, opinion }) => ({
        sourceExpressionUuid,
        stance,
        opinion,
      })),
      problemUuid: selectedProblem?.uuid,
      message,
    }),
    onSuccess: (res, variables) => {
      setPendingUserMessage('')
      setConversationUuid(res.conversationUuid)
      // 仅在用户主动要求且 AI 真正产出观点正文时刷新草稿与 generationUuid；纯讨论轮次保留既有草稿状态。
      if (res.markdown.trim()) {
        setGenerationUuid(res.generationUuid)
        setGeneratedProblemUuid(res.problemUuid ?? '')
        setGeneratedRelationsKey(variables.relationsKey)
        setProblemRuleSatisfied(res.problemRuleSatisfied)
        setProblemRuleFeedback(res.problemRuleFeedback ?? '')
        setGraphPromptFeedback(res.graphPromptFeedback ?? '')
        setDraftTitle(res.title)
        setDraftMarkdown(res.markdown)
      }
      // 将 AI 根据对话判定的引用态度与理由回填到已选引用清单（本人自引保持锁定）
      const aiCiteMap = new Map((res.citations ?? []).map((c) => [c.sourceExpressionUuid, c]))
      setSelectedCitations((curr) => curr.map((item) => {
        if (item.isSelf) {
          return { ...item, stance: 'adopt', opinion: SELF_CITATION_FIXED_OPINION }
        }
        const filled = aiCiteMap.get(item.sourceExpressionUuid)
        if (!filled) return item
        return {
          ...item,
          stance: filled.stance ?? item.stance,
          opinion: filled.opinion ?? item.opinion,
        }
      }))
      setMessages(res.messages ?? [])
      setDraftModel(res.model)
      setErrorText('')
    },
    onError: (err, variables) => {
      const msg = err instanceof Error ? err.message : '固定 AI 推理失败，请重试'
      setPendingUserMessage('')
      setChatInput((curr) => (curr.trim() ? curr : variables.message))
      setErrorText(msg)
      showToast({ kind: 'error', message: msg })
    },
  })

  const publishMutation = useMutation({
    mutationFn: async () => {
      if (!generationUuid) throw new Error('请先通过与 AI 对话生成新一版观点后再发布')
      if (relationsStale) {
        throw new Error('你在生成草稿后修改了关联内容，请先在 AI 对话中重新生成观点后再发布')
      }
      if (unfilledCitationCount > 0) {
        throw new Error('还有引用观点尚未由 AI 补全态度与理由，请先在对话中说明你的看法')
      }
      if (selectedProblem && (generatedProblemUuid !== selectedProblem.uuid || !problemRuleSatisfied)) {
        throw new Error('请先在 AI 对话中满足所选问题的规则后再发布')
      }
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
      void cloudDraft.remove()
      void queryClient.invalidateQueries({ queryKey: expressionKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['profiles'] })
      void queryClient.invalidateQueries({ queryKey: ['graphs'] })
      void queryClient.invalidateQueries({ queryKey: ['problems'] })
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
  const relationCount = (selectedProblem ? 1 : 0) + selectedActions.length + selectedCitations.length
  const unfilledCitationCount = selectedCitations.filter(
    (c) => !c.isSelf && (!c.stance || !(c.opinion ?? '').trim()),
  ).length

  const problemRuleStatus: ProblemRuleStatus = !selectedProblem
    ? 'none'
    : !generationUuid || generatedProblemUuid !== selectedProblem.uuid
      ? 'pending'
      : problemRuleSatisfied
        ? 'passed'
        : 'failed'

  const currentRelationsKey = buildRelationsSnapshotKey(
    selectedProblem?.uuid,
    selectedActions.map((a) => a.uuid),
    selectedCitations.map((c) => c.sourceExpressionUuid),
  )
  const relationsStale = Boolean(
    generationUuid && generatedRelationsKey && currentRelationsKey !== generatedRelationsKey,
  )

  const publishBlockers = getExpressionPublishBlockers({
    isRevising: Boolean(expressionUuid),
    hasGeneration: Boolean(generationUuid),
    draftMarkdown,
    draftTitleLength,
    draftMarkdownLength,
    unfilledCitationCount,
    relationsStale,
    selectedProblemTitle: selectedProblem?.title,
    problemRuleStatus,
    problemRuleFeedback,
  })
  const canPublish = publishBlockers.length === 0 && !publishMutation.isPending

  const draftScope = useMemo<DraftScope>(
    () => (expressionUuid
      ? { type: 'expression', graphUuid: graph.uuid, nodeUuid: expressionUuid }
      : { type: 'expression', graphUuid: graph.uuid }),
    [graph.uuid, expressionUuid],
  )

  const baselineDraftPayload = useMemo<ExpressionCloudDraftPayload>(() => ({
    schemaVersion: EXPRESSION_DRAFT_SCHEMA_VERSION,
    problemUuid: revising?.problem?.uuid,
    actionUuids: (revising?.evidenceActions ?? []).map((a) => a.uuid),
    citations: (revising?.citations ?? []).map((c) => {
      const isSelf = Boolean(currentUserUuid && c.sourceAuthor?.uuid === currentUserUuid)
      return {
        sourceExpressionUuid: c.sourceExpressionUuid,
        stance: isSelf ? 'adopt' : c.stance,
        opinion: isSelf ? SELF_CITATION_FIXED_OPINION : c.opinion,
      }
    }),
    conversationUuid: revising?.conversationUuid || undefined,
    generationUuid: undefined,
    generatedProblemUuid: undefined,
    generatedRelationsKey: undefined,
    chatInput: '',
  }), [revising, currentUserUuid])

  const currentDraftPayload = useMemo<ExpressionCloudDraftPayload>(() => ({
    schemaVersion: EXPRESSION_DRAFT_SCHEMA_VERSION,
    problemUuid: selectedProblem?.uuid,
    actionUuids: selectedActions.map((a) => a.uuid),
    citations: selectedCitations.map(({ sourceExpressionUuid, stance, opinion }) => ({
      sourceExpressionUuid,
      stance,
      opinion,
    })),
    conversationUuid,
    generationUuid: generationUuid || undefined,
    generatedProblemUuid: generatedProblemUuid || undefined,
    generatedRelationsKey: generatedRelationsKey || undefined,
    chatInput,
  }), [
    selectedProblem?.uuid,
    selectedActions,
    selectedCitations,
    conversationUuid,
    generationUuid,
    generatedProblemUuid,
    generatedRelationsKey,
    chatInput,
  ])

  const hasDraftContent = hasExpressionDraftContent(currentDraftPayload, baselineDraftPayload)

  const resetToBaseline = () => {
    setSelectedProblem(
      revising?.problem
        ? {
            uuid: revising.problem.uuid,
            kind: revising.problem.kind,
            title: revising.problem.title,
            ruleText: revising.problem.ruleText ?? '',
          }
        : null,
    )
    setSelectedActions(revising?.evidenceActions ?? [])
    setSelectedCitations(revising?.citations.map((c) => toSelectedCitation(c, currentUserUuid)) ?? [])
    setConversationUuid(revising?.conversationUuid || undefined)
    setGenerationUuid('')
    setGeneratedProblemUuid('')
    setGeneratedRelationsKey('')
    setProblemRuleSatisfied(true)
    setProblemRuleFeedback('')
    setGraphPromptFeedback('')
    setMessages(revising?.messages ?? [])
    setDraftTitle(revising?.title ?? '')
    setDraftMarkdown(revising?.markdown ?? '')
    setDraftModel(revising?.model ?? '')
    setChatInput('')
    setPendingUserMessage('')
    setErrorText('')
  }

  const cloudDraft = useExpressionCloudDraft({
    scope: draftScope,
    graphUuid: graph.uuid,
    enabled: !expressionUuid || !revisingQuery.isLoading,
    payload: currentDraftPayload,
    hasContent: hasDraftContent,
    onHydrated: (resolved, raw) => {
      let dropped = 0
      if (raw.problemUuid && !resolved.problem) dropped += 1
      dropped += Math.max(0, raw.actionUuids.length - resolved.actions.length)
      const mergedCitations = mergeResolvedDraftCitations(raw.citations, resolved.citations, currentUserUuid)
      dropped += mergedCitations.droppedCount

      setSelectedProblem(
        resolved.problem
          ? {
              uuid: resolved.problem.uuid,
              kind: resolved.problem.kind,
              title: resolved.problem.title,
              ruleText: resolved.problem.ruleText ?? '',
            }
          : null,
      )
      setSelectedActions(resolved.actions)
      setSelectedCitations(mergedCitations.items)
      if (resolved.conversationUuid) {
        setConversationUuid(resolved.conversationUuid)
        setMessages(resolved.messages)
      }
      if (resolved.generation) {
        setGenerationUuid(resolved.generation.uuid)
        setGeneratedProblemUuid(resolved.generation.problemUuid ?? '')
        setGeneratedRelationsKey(raw.generatedRelationsKey ?? '')
        setProblemRuleSatisfied(resolved.generation.problemRuleSatisfied)
        setProblemRuleFeedback(resolved.generation.problemRuleFeedback ?? '')
        setGraphPromptFeedback(resolved.generation.graphPromptFeedback ?? '')
        setDraftTitle(resolved.generation.title)
        setDraftMarkdown(resolved.generation.markdown)
        setDraftModel(resolved.generation.model)
      }
      setChatInput(raw.chatInput)
      if (dropped > 0) {
        showToast({ message: `草稿中 ${dropped} 项已删除的关联内容已自动移除` })
      }
    },
    onSchemaMismatch: () => {
      showToast({ message: '因编辑功能升级，旧观点草稿已自动清空' })
    },
    onDiscardReset: resetToBaseline,
  })

  const handleRequestBack = async () => {
    if (!hasDraftContent && !pendingUserMessage) {
      onBack()
      return
    }
    if (!pendingUserMessage && !cloudDraft.hasPendingSync && cloudDraft.status === 'saved') {
      onBack()
      return
    }
    if (!pendingUserMessage && cloudDraft.status === 'saving') {
      const ok = await cloudDraft.flush()
      if (ok) {
        onBack()
        return
      }
    }
    setConfirmLeaveOpen(true)
  }

  const handleSelectBlockerTab = (tab: 'chat' | 'relations') => {
    setActiveTab(tab)
    if (tab === 'chat') setChatFocusSeq((seq) => seq + 1)
  }

  const handleSend = (event: React.FormEvent) => {
    event.preventDefault()
    if (!trimmedChat || chatOverLimit || generateMutation.isPending) return
    setErrorText('')
    setPendingUserMessage(trimmedChat)
    setChatInput('')
    generateMutation.mutate({ message: trimmedChat, relationsKey: currentRelationsKey })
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
        <div className="relative flex min-w-0 items-center">
          <div className="absolute right-full top-1/2 mr-2.5 flex -translate-y-1/2">
            <BackButton label="返回引文图" onBack={handleRequestBack} />
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            {expressionUuid ? '修改观点' : '写观点'}
          </h1>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <LocalDraftControls
            status={cloudDraft.status}
            hasDraft={hasDraftContent}
            savedAt={cloudDraft.savedAt}
            restored={cloudDraft.restored}
            disabled={generateMutation.isPending || publishMutation.isPending}
            onDiscard={cloudDraft.discard}
            onRetry={cloudDraft.retry}
          />
          <button
            type="button"
            disabled={!canPublish}
            onClick={() => publishMutation.mutate()}
            className="primary-button"
          >
            <Check size={15} />
            {publishMutation.isPending ? '保存中…' : (expressionUuid ? '确认更新观点' : '发布这条观点')}
          </button>
        </div>
      </header>

      {/* 全宽单卡片四 Tab 工作台 */}
      <div className="mt-4 flex min-h-[480px] flex-1 flex-col overflow-hidden rounded-xl border border-line bg-surface">
        <TabsRoot
          value={activeTab}
          onValueChange={(next) => setActiveTab(next as ComposerTab)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-5">
            <TabsList showDivider={false} flush>
              <TabsTrigger value="chat">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles size={15} />
                  AI 对话
                </span>
              </TabsTrigger>
              <TabsTrigger value="relations">
                <span className="inline-flex items-center gap-1.5">
                  <Link2 size={15} />
                  关联
                  {relationCount > 0 && (
                    <span className="text-xs font-normal tabular-nums opacity-75">{relationCount}</span>
                  )}
                </span>
              </TabsTrigger>
              <TabsTrigger value="preview">
                <span className="inline-flex items-center gap-1.5">
                  <Lightbulb size={15} />
                  观点
                </span>
              </TabsTrigger>
              <TabsTrigger value="guide">
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen size={15} />
                  观点规范
                </span>
              </TabsTrigger>
            </TabsList>

            <PublishReadinessIndicator
              blockers={publishBlockers}
              onSelectTab={handleSelectBlockerTab}
            />
          </div>

          <TabsContent value="chat" keepMounted className="flex min-h-0 flex-1 flex-col">
            <ExpressionComposerChatTab
              selectedProblem={selectedProblem}
              problemRuleStatus={problemRuleStatus}
              graphPromptFeedback={graphPromptFeedback}
              messages={messages}
              pendingUserMessage={pendingUserMessage}
              draftModel={draftModel}
              draftTitle={draftTitle}
              draftReady={Boolean(generationUuid && draftMarkdown)}
              selectedActionCount={selectedActions.length}
              selectedCitationCount={selectedCitations.length}
              chatInput={chatInput}
              chatLength={chatLength}
              chatOverLimit={chatOverLimit}
              focusInputSeq={chatFocusSeq}
              sending={generateMutation.isPending}
              errorText={errorText}
              onChatInputChange={setChatInput}
              onSend={handleSend}
              onOpenRelations={() => setActiveTab('relations')}
              onOpenPreview={() => setActiveTab('preview')}
            />
          </TabsContent>

          <TabsContent value="relations" keepMounted className="min-h-0 flex-1">
            <ExpressionComposerRelationsTab
              selectedProblem={selectedProblem}
              selectedActions={selectedActions}
              selectedCitations={selectedCitations}
              onOpenProblemPicker={() => setProblemPickerOpen(true)}
              onRemoveProblem={() => setSelectedProblem(null)}
              onOpenActionPicker={() => setActionPickerOpen(true)}
              onRemoveAction={removeAction}
              onOpenCitationPicker={() => setCitationPickerOpen(true)}
              onRemoveCitation={removeCitation}
            />
          </TabsContent>

          <TabsContent value="preview" keepMounted className="min-h-0 flex-1">
            <ExpressionComposerPreviewTab
              isRevising={Boolean(expressionUuid)}
              isNewDraft={Boolean(generationUuid)}
              draftTitle={draftTitle}
              draftMarkdown={draftMarkdown}
              draftModel={draftModel}
              draftTitleLength={draftTitleLength}
              draftMarkdownLength={draftMarkdownLength}
              problemTitle={selectedProblem?.title}
              problemRuleSatisfied={problemRuleStatus === 'passed'}
              problemRuleFeedback={problemRuleStatus === 'passed' || problemRuleStatus === 'failed' ? problemRuleFeedback : ''}
              graphPromptFeedback={graphPromptFeedback}
            />
          </TabsContent>

          <TabsContent value="guide" keepMounted className="min-h-0 flex-1">
            <ExpressionComposerGuideTab
              graphTitle={graph.title}
              expressionPrompt={graph.expressionPrompt}
              graphPromptFeedback={graphPromptFeedback}
            />
          </TabsContent>
        </TabsRoot>
      </div>

      <ExpressionProblemPickerDialog
        open={problemPickerOpen}
        graphUuid={graph.uuid}
        selectedProblem={selectedProblem}
        onOpenChange={setProblemPickerOpen}
        onConfirm={setSelectedProblem}
      />

      <ExpressionActionPickerDialog
        open={actionPickerOpen}
        currentUserUuid={currentUserUuid}
        selectedActions={selectedActions}
        onOpenChange={setActionPickerOpen}
        onConfirm={setSelectedActions}
      />

      <ExpressionCitationPickerDialog
        open={citationPickerOpen}
        graphUuid={graph.uuid}
        currentUserUuid={currentUserUuid}
        excludeExpressionUuid={revising?.uuid}
        selectedCitations={selectedCitations}
        onOpenChange={setCitationPickerOpen}
        onConfirm={setSelectedCitations}
      />

      <Dialog
        open={confirmLeaveOpen}
        onOpenChange={setConfirmLeaveOpen}
        eyebrow={expressionUuid ? '放弃修改' : '离开写观点'}
        title="当前内容尚未发布，确定离开吗？"
        description="离开后当前未发布的草稿、对话进度与刚调整的关联将不会被保留。"
        className="w-[min(calc(100%-32px),420px)]"
      >
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            className="quiet-button"
            onClick={() => setConfirmLeaveOpen(false)}
          >
            继续编辑
          </button>
          <button
            type="button"
            className="primary-button bg-coral hover:bg-coral/90"
            onClick={() => {
              setConfirmLeaveOpen(false)
              onBack()
            }}
          >
            确认离开
          </button>
        </div>
      </Dialog>
    </section>
  )
}
