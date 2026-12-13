import { BookOpen, Check, Lightbulb, Link2, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Popover } from 'radix-ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createExpression,
  expressionKeys,
  generateExpression,
  readExpressionDetail,
  updateExpression,
} from '../../../entities/expression/api/expressions'
import {
  EXPRESSION_CHAT_MESSAGE_LIMIT,
  EXPRESSION_MARKDOWN_LIMIT,
  EXPRESSION_TITLE_LIMIT,
  SELF_CITATION_FIXED_OPINION,
} from '../../../entities/expression/model/limits'
import type {
  CitationInput,
  EvidenceActionView,
  ExpressionCitationView,
  ExpressionMessageView,
  ExpressionView,
} from '../../../entities/expression/model/types'
import type { Graph } from '../../../entities/graph/model/types'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { BackButton } from '../../../shared/ui/navigation/BackButton'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { useToast } from '../../../shared/ui/toast/useToast'
import { ExpressionActionPickerDialog } from './ExpressionActionPickerDialog'
import {
  ExpressionCitationPickerDialog,
  type SelectedCitationItem,
} from './ExpressionCitationPickerDialog'
import { ExpressionComposerChatTab, type ProblemRuleStatus } from './ExpressionComposerChatTab'
import { ExpressionComposerPreviewTab } from './ExpressionComposerPreviewTab'
import { ExpressionComposerRelationsTab } from './ExpressionComposerRelationsTab'
import {
  ExpressionProblemPickerDialog,
  type SelectedProblemItem,
} from './ExpressionProblemPickerDialog'

export type ComposerTab = 'chat' | 'relations' | 'preview'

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
    sourceAuthorName: c.sourceAuthor?.name ?? '',
    isSelf,
  }
}

/** 独立整页「写观点 / 修改观点」工作台：全宽单卡片 3 Tab 布局（AI 对话 / 关联 / 观点）。 */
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
  const [problemRuleSatisfied, setProblemRuleSatisfied] = useState<boolean>(true)
  const [problemRuleFeedback, setProblemRuleFeedback] = useState<string>('')
  const [messages, setMessages] = useState<ExpressionMessageView[]>(() => revising?.messages ?? [])
  const [draftTitle, setDraftTitle] = useState(() => revising?.title ?? '')
  const [draftMarkdown, setDraftMarkdown] = useState(() => revising?.markdown ?? '')
  const [draftModel, setDraftModel] = useState(() => revising?.model ?? '')
  const [chatInput, setChatInput] = useState('')
  const [errorText, setErrorText] = useState('')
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

  const updateCitation = (sourceUuid: string, patch: Partial<CitationInput>) => {
    setSelectedCitations((curr) => curr.map((c) => {
      if (c.sourceExpressionUuid !== sourceUuid || c.isSelf) return c
      return { ...c, ...patch }
    }))
  }

  const generateMutation = useMutation({
    mutationFn: () => generateExpression({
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
      message: chatInput.trim(),
    }),
    onSuccess: (res) => {
      setConversationUuid(res.conversationUuid)
      setGenerationUuid(res.generationUuid)
      setGeneratedProblemUuid(res.problemUuid ?? '')
      setProblemRuleSatisfied(res.problemRuleSatisfied)
      setProblemRuleFeedback(res.problemRuleFeedback ?? '')
      setMessages(res.messages)
      setDraftTitle(res.title)
      setDraftMarkdown(res.markdown)
      setDraftModel(res.model)
      setChatInput('')
      setErrorText('')
    },
    onError: (err) => {
      setErrorText(err instanceof Error ? err.message : '固定 AI 推理失败，请重试')
    },
  })

  const publishMutation = useMutation({
    mutationFn: async () => {
      if (!generationUuid) throw new Error('请先通过与 AI 对话生成新一版观点后再发布')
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
  const draftOverLimit = draftTitleLength > EXPRESSION_TITLE_LIMIT || draftMarkdownLength > EXPRESSION_MARKDOWN_LIMIT
  const relationCount = (selectedProblem ? 1 : 0) + selectedActions.length + selectedCitations.length
  const missingCitationOpinionCount = selectedCitations.filter((c) => !c.isSelf && !(c.opinion ?? '').trim()).length

  const problemRuleStatus: ProblemRuleStatus = !selectedProblem
    ? 'none'
    : !generationUuid || generatedProblemUuid !== selectedProblem.uuid
      ? 'pending'
      : problemRuleSatisfied
        ? 'passed'
        : 'failed'
  const problemRuleBlocked = Boolean(selectedProblem) && problemRuleStatus !== 'passed'

  const statusMeta = generateMutation.isPending
    ? { text: '正在推理…', dot: 'bg-signal' }
    : publishMutation.isPending
      ? { text: '保存中…', dot: 'bg-signal' }
      : missingCitationOpinionCount > 0
        ? { text: '待补引用理由', dot: 'bg-warning' }
        : problemRuleStatus === 'failed'
          ? { text: '未满足问题规则', dot: 'bg-coral' }
          : problemRuleStatus === 'pending' && generationUuid
            ? { text: '待核验问题规则', dot: 'bg-warning' }
            : draftOverLimit
              ? { text: '字数超出上限', dot: 'bg-coral' }
              : generationUuid
                ? { text: problemRuleStatus === 'passed' ? '规则已通过 · 可发布' : '草稿已就绪', dot: 'bg-adopt' }
                : draftMarkdown
                  ? { text: '已发布版本', dot: 'bg-muted' }
                  : { text: '等待生成', dot: 'bg-muted' }

  const handleSend = (event: React.FormEvent) => {
    event.preventDefault()
    if (!trimmedChat || chatOverLimit || generateMutation.isPending) return
    if (missingCitationOpinionCount > 0) {
      setErrorText(`还有 ${missingCitationOpinionCount} 条引用观点未填写理由，请先在「关联」中补充`)
      return
    }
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
        <div className="relative flex min-w-0 items-center">
          <div className="absolute right-full top-1/2 mr-2.5 flex -translate-y-1/2">
            <BackButton label="返回引文图" onBack={onBack} />
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            {expressionUuid ? '修改观点' : '写观点'}
          </h1>
        </div>
        <button
          type="button"
          title={problemRuleBlocked ? '请先在 AI 对话中满足所选问题的规则后再发布' : undefined}
          disabled={!generationUuid || draftOverLimit || problemRuleBlocked || publishMutation.isPending}
          onClick={() => publishMutation.mutate()}
          className="primary-button"
        >
          <Check size={15} />
          {publishMutation.isPending ? '保存中…' : (expressionUuid ? '确认更新观点' : '发布这条观点')}
        </button>
      </header>

      {/* 全宽单卡片三 Tab 工作台 */}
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
                  {missingCitationOpinionCount > 0 && (
                    <span className="size-1.5 rounded-full bg-warning" title="有引用观点尚未填写理由" />
                  )}
                </span>
              </TabsTrigger>
              <TabsTrigger value="preview">
                <span className="inline-flex items-center gap-1.5">
                  <Lightbulb size={15} />
                  观点
                  {Boolean(generationUuid && draftMarkdown) && (
                    <span className="size-1.5 rounded-full bg-signal" title="已生成新一版草稿" />
                  )}
                </span>
              </TabsTrigger>
            </TabsList>

            <div className="flex shrink-0 items-center gap-3 py-1.5">
              <Popover.Root>
                <Popover.Trigger asChild>
                  <button
                    type="button"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border-0 bg-transparent px-2 py-1 text-xs text-muted transition-colors hover:bg-soft hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                  >
                    <BookOpen size={13} />
                    观点规范
                  </button>
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Content
                    sideOffset={8}
                    collisionPadding={12}
                    align="end"
                    className="z-[90] w-[320px] max-w-[calc(100vw-24px)] rounded-xl border border-line bg-surface p-4 text-xs leading-6 text-copy shadow-app outline-none"
                  >
                    <p className="mb-1.5 font-semibold text-ink">本引文图观点规范</p>
                    <p className="whitespace-pre-wrap">
                      {graph.expressionPrompt?.trim() || '遵循真实行动依据与他人引文边界，清晰推导并给出可核验结论。'}
                    </p>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>

              <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                <span className={`size-1.5 shrink-0 rounded-full ${statusMeta.dot}`} />
                {statusMeta.text}
              </span>
            </div>
          </div>

          <TabsContent value="chat" keepMounted className="flex min-h-0 flex-1 flex-col">
            <ExpressionComposerChatTab
              expressionPrompt={graph.expressionPrompt}
              selectedProblem={selectedProblem}
              problemRuleStatus={problemRuleStatus}
              problemRuleFeedback={problemRuleFeedback}
              messages={messages}
              draftModel={draftModel}
              draftTitle={draftTitle}
              draftReady={Boolean(generationUuid && draftMarkdown)}
              selectedActionCount={selectedActions.length}
              selectedCitationCount={selectedCitations.length}
              missingCitationOpinionCount={missingCitationOpinionCount}
              chatInput={chatInput}
              chatLength={chatLength}
              chatOverLimit={chatOverLimit}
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
              onUpdateCitation={updateCitation}
            />
          </TabsContent>

          <TabsContent value="preview" keepMounted className="min-h-0 flex-1">
            <ExpressionComposerPreviewTab
              draftTitle={draftTitle}
              draftMarkdown={draftMarkdown}
              draftModel={draftModel}
              draftTitleLength={draftTitleLength}
              draftMarkdownLength={draftMarkdownLength}
              onOpenChat={() => setActiveTab('chat')}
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
    </section>
  )
}
