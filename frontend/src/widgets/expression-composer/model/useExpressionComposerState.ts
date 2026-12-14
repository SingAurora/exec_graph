import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { DraftScope } from '../../../entities/draft/api/drafts'
import {
  createExpression,
  expressionKeys,
  generateExpressionStream,
  readExpressionDetail,
  updateExpression,
} from '../../../entities/expression/api/expressions'
import {
  EXPRESSION_CHAT_MESSAGE_LIMIT,
  SELF_CITATION_FIXED_OPINION,
} from '../../../entities/expression/model/limits'
import type {
  EvidenceActionView,
  ExpressionMessageView,
  ExpressionView,
  SuggestedCitationView,
} from '../../../entities/expression/model/types'
import { useToast } from '../../../shared/ui/toast/useToast'
import {
  appendAdoptedAction,
  appendAdoptedCitation,
  applyGenerateStreamEvent,
  mergeAIGeneratedCitations,
  toSelectedCitation,
} from '../lib/composer-helpers'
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
import type {
  ComposerLiveProgress,
  ComposerMessageExtra,
} from '../ui/ComposerAssistantEnhancements'
import type { SelectedCitationItem } from '../ui/ExpressionCitationPickerDialog'
import type { ProblemRuleStatus } from '../ui/ExpressionComposerChatTab'
import type { SelectedProblemItem } from '../ui/ExpressionProblemPickerDialog'
import { useExpressionCloudDraft } from './useExpressionCloudDraft'

type UseExpressionComposerStateOptions = {
  graphUuid: string
  currentUserUuid: string
  expressionUuid?: string
  onBack: () => void
  onPublished: (expr: ExpressionView) => void
}

/** 写观点 / 修改观点工作台的状态与业务编排 Hook：负责详情水合、云端草稿、AI 对话与发布提交。 */
export function useExpressionComposerState({
  graphUuid,
  currentUserUuid,
  expressionUuid,
  onBack,
  onPublished,
}: UseExpressionComposerStateOptions) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const revisingQuery = useQuery({
    queryKey: expressionKeys.detail(expressionUuid ?? ''),
    queryFn: ({ signal }) => readExpressionDetail(expressionUuid!, signal),
    enabled: Boolean(expressionUuid),
  })
  const revising = expressionUuid ? (revisingQuery.data ?? null) : null
  const hydratedRef = useRef<string | undefined>(revising?.uuid)

  const [selectedProblem, setSelectedProblem] = useState<SelectedProblemItem | null>(() => (
    revising?.problem
      ? { uuid: revising.problem.uuid, kind: revising.problem.kind, title: revising.problem.title, ruleText: revising.problem.ruleText ?? '' }
      : null
  ))
  const [selectedActions, setSelectedActions] = useState<EvidenceActionView[]>(() => revising?.evidenceActions ?? [])
  const [selectedCitations, setSelectedCitations] = useState<SelectedCitationItem[]>(
    () => revising?.citations.map((c) => toSelectedCitation(c, currentUserUuid)) ?? [],
  )
  const [conversationUuid, setConversationUuid] = useState<string | undefined>(() => revising?.conversationUuid || undefined)
  const [generationUuid, setGenerationUuid] = useState('')
  const [generatedProblemUuid, setGeneratedProblemUuid] = useState('')
  const [generatedRelationsKey, setGeneratedRelationsKey] = useState('')
  const [problemRuleSatisfied, setProblemRuleSatisfied] = useState(true)
  const [problemRuleFeedback, setProblemRuleFeedback] = useState('')
  const [graphPromptFeedback, setGraphPromptFeedback] = useState('')
  const [messages, setMessages] = useState<ExpressionMessageView[]>(() => revising?.messages ?? [])
  const [messageExtras, setMessageExtras] = useState<Record<string, ComposerMessageExtra>>({})
  const [liveProgress, setLiveProgress] = useState<ComposerLiveProgress | null>(null)
  const [draftTitle, setDraftTitle] = useState(() => revising?.title ?? '')
  const [draftMarkdown, setDraftMarkdown] = useState(() => revising?.markdown ?? '')
  const [draftModel, setDraftModel] = useState(() => revising?.model ?? '')
  const [chatInput, setChatInput] = useState('')
  const [pendingUserMessage, setPendingUserMessage] = useState('')
  const [errorText, setErrorText] = useState('')
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false)

  useEffect(() => {
    if (!revising || hydratedRef.current === revising.uuid) return
    hydratedRef.current = revising.uuid
    setSelectedProblem(
      revising.problem
        ? { uuid: revising.problem.uuid, kind: revising.problem.kind, title: revising.problem.title, ruleText: revising.problem.ruleText ?? '' }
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

  const trimmedChat = chatInput.trim()
  const chatLength = [...trimmedChat].length
  const chatOverLimit = chatLength > EXPRESSION_CHAT_MESSAGE_LIMIT
  const draftTitleLength = [...draftTitle.trim()].length
  const draftMarkdownLength = [...draftMarkdown.trim()].length
  const relationCount = (selectedProblem ? 1 : 0) + selectedActions.length + selectedCitations.length
  const unfilledCitationCount = selectedCitations.filter((c) => !c.isSelf && (!c.stance || !(c.opinion ?? '').trim())).length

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
  const relationsStale = Boolean(generationUuid && generatedRelationsKey && currentRelationsKey !== generatedRelationsKey)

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

  const draftScope = useMemo<DraftScope>(
    () => (expressionUuid ? { type: 'expression', graphUuid, nodeUuid: expressionUuid } : { type: 'expression', graphUuid }),
    [graphUuid, expressionUuid],
  )

  const baselineDraftPayload = useMemo<ExpressionCloudDraftPayload>(() => ({
    schemaVersion: EXPRESSION_DRAFT_SCHEMA_VERSION,
    problemUuid: revising?.problem?.uuid,
    actionUuids: (revising?.evidenceActions ?? []).map((a) => a.uuid),
    citations: (revising?.citations ?? []).map((c) => {
      const isSelf = Boolean(currentUserUuid && c.sourceAuthor?.uuid === currentUserUuid)
      return { sourceExpressionUuid: c.sourceExpressionUuid, stance: isSelf ? 'adopt' : c.stance, opinion: isSelf ? SELF_CITATION_FIXED_OPINION : c.opinion }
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
    citations: selectedCitations.map(({ sourceExpressionUuid, stance, opinion }) => ({ sourceExpressionUuid, stance, opinion })),
    conversationUuid,
    generationUuid: generationUuid || undefined,
    generatedProblemUuid: generatedProblemUuid || undefined,
    generatedRelationsKey: generatedRelationsKey || undefined,
    chatInput,
  }), [selectedProblem?.uuid, selectedActions, selectedCitations, conversationUuid, generationUuid, generatedProblemUuid, generatedRelationsKey, chatInput])

  const hasDraftContent = hasExpressionDraftContent(currentDraftPayload, baselineDraftPayload)

  const resetToBaseline = () => {
    setSelectedProblem(revising?.problem ? { uuid: revising.problem.uuid, kind: revising.problem.kind, title: revising.problem.title, ruleText: revising.problem.ruleText ?? '' } : null)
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
    setMessageExtras({})
    setDraftTitle(revising?.title ?? '')
    setDraftMarkdown(revising?.markdown ?? '')
    setDraftModel(revising?.model ?? '')
    setChatInput('')
    setPendingUserMessage('')
    setErrorText('')
  }

  const cloudDraft = useExpressionCloudDraft({
    scope: draftScope,
    graphUuid,
    enabled: !expressionUuid || !revisingQuery.isLoading,
    payload: currentDraftPayload,
    hasContent: hasDraftContent,
    onHydrated: (resolved, raw) => {
      let dropped = 0
      if (raw.problemUuid && !resolved.problem) dropped += 1
      dropped += Math.max(0, raw.actionUuids.length - resolved.actions.length)
      const mergedCitations = mergeResolvedDraftCitations(raw.citations, resolved.citations, currentUserUuid)
      dropped += mergedCitations.droppedCount

      setSelectedProblem(resolved.problem ? { uuid: resolved.problem.uuid, kind: resolved.problem.kind, title: resolved.problem.title, ruleText: resolved.problem.ruleText ?? '' } : null)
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
      if (dropped > 0) showToast({ message: `草稿中 ${dropped} 项已删除的关联内容已自动移除` })
    },
    onSchemaMismatch: () => showToast({ message: '因编辑功能升级，旧观点草稿已自动清空' }),
    onDiscardReset: resetToBaseline,
  })

  const generateMutation = useMutation({
    mutationFn: ({ message }: { message: string; relationsKey: string }) => generateExpressionStream({
      graphUuid,
      expressionUuid: revising?.uuid,
      conversationUuid,
      actionUuids: selectedActions.map((a) => a.uuid),
      citations: selectedCitations.map(({ sourceExpressionUuid, stance, opinion }) => ({ sourceExpressionUuid, stance, opinion })),
      problemUuid: selectedProblem?.uuid,
      message,
    }, (event) => {
      setLiveProgress((curr) => applyGenerateStreamEvent(curr, event))
    }),
    onSuccess: (res, variables) => {
      setLiveProgress(null)
      setPendingUserMessage('')
      setConversationUuid(res.conversationUuid)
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
      setSelectedCitations((curr) => mergeAIGeneratedCitations(curr, res.citations ?? []))
      const nextMessages = res.messages ?? []
      setMessages(nextMessages)
      const latestAIMsg = [...nextMessages].reverse().find((m) => m.speaker === 'ai')
      const toolTraces = res.toolTraces ?? []
      const suggestedActions = res.suggestedActions ?? []
      const suggestedCitations = res.suggestedCitations ?? []
      if (latestAIMsg && (toolTraces.length > 0 || suggestedActions.length > 0 || suggestedCitations.length > 0)) {
        setMessageExtras((curr) => ({
          ...curr,
          [latestAIMsg.uuid]: { toolTraces, suggestedActions, suggestedCitations },
        }))
      }
      setDraftModel(res.model)
      setErrorText('')
    },
    onError: (err, variables) => {
      const msg = err instanceof Error ? err.message : '固定 AI 推理失败，请重试'
      setLiveProgress(null)
      setPendingUserMessage('')
      setChatInput((curr) => (curr.trim() ? curr : variables.message))
      setErrorText(msg)
      showToast({ kind: 'error', message: msg })
    },
  })

  const publishMutation = useMutation({
    mutationFn: async () => {
      if (!generationUuid) throw new Error('请先通过与 AI 对话生成新一版观点后再发布')
      if (relationsStale) throw new Error('你在生成草稿后修改了关联内容，请先在 AI 对话中重新生成观点后再发布')
      if (unfilledCitationCount > 0) throw new Error('还有引用观点尚未由 AI 补全态度与理由，请先在对话中说明你的看法')
      if (selectedProblem && (generatedProblemUuid !== selectedProblem.uuid || !problemRuleSatisfied)) {
        throw new Error('请先在 AI 对话中满足所选问题的规则后再发布')
      }
      return revising
        ? updateExpression({ expressionUuid: revising.uuid, generationUuid, version: revising.version })
        : createExpression(generationUuid)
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
    onError: (err) => setErrorText(err instanceof Error ? err.message : '保存失败，请重试'),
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

  const handleSend = (event: React.FormEvent) => {
    event.preventDefault()
    if (!trimmedChat || chatOverLimit || generateMutation.isPending) return
    setErrorText('')
    setPendingUserMessage(trimmedChat)
    setChatInput('')
    generateMutation.mutate({ message: trimmedChat, relationsKey: currentRelationsKey })
  }

  const adoptSuggestedAction = (action: EvidenceActionView) => {
    let added = false
    setSelectedActions((curr) => {
      const res = appendAdoptedAction(curr, action)
      added = res.added
      return res.next
    })
    if (added) {
      showToast({ message: `已加入行动依据「${action.title || '个人行动记录'}」` })
    }
  }

  const adoptSuggestedCitation = (cite: SuggestedCitationView) => {
    let added = false
    setSelectedCitations((curr) => {
      const res = appendAdoptedCitation(curr, cite)
      added = res.added
      return res.next
    })
    if (added) {
      showToast({ message: `已加入引用观点「${cite.title || '观点'}」` })
    }
  }

  return {
    revising,
    revisingLoading: Boolean(expressionUuid && revisingQuery.isLoading),
    selectedProblem,
    setSelectedProblem,
    selectedActions,
    setSelectedActions,
    adoptSuggestedAction,
    removeAction: (uuid: string) => setSelectedActions((curr) => curr.filter((a) => a.uuid !== uuid)),
    selectedCitations,
    setSelectedCitations,
    adoptSuggestedCitation,
    removeCitation: (sourceUuid: string) => setSelectedCitations((curr) => curr.filter((c) => c.sourceExpressionUuid !== sourceUuid)),
    generationUuid,
    problemRuleStatus,
    problemRuleFeedback,
    graphPromptFeedback,
    messages,
    messageExtras,
    liveProgress,
    draftTitle,
    draftMarkdown,
    draftModel,
    draftTitleLength,
    draftMarkdownLength,
    chatInput,
    setChatInput,
    chatLength,
    chatOverLimit,
    pendingUserMessage,
    errorText,
    relationCount,
    publishBlockers,
    canPublish: publishBlockers.length === 0 && !publishMutation.isPending,
    sending: generateMutation.isPending,
    publishing: publishMutation.isPending,
    publish: () => publishMutation.mutate(),
    hasDraftContent,
    cloudDraft,
    confirmLeaveOpen,
    setConfirmLeaveOpen,
    handleRequestBack,
    handleSend,
  }
}
