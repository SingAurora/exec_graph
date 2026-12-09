import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Link2, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react'
import type { ActionExpressionMessage, ActionNode } from '../../entities/action/model/types'
import type { ChatMessage } from '../../shared/model/content'
import type { UserProfile } from '../../entities/profile/model/types'
import { canEditActionExpression, getActionExpression } from '../../entities/action/lib/expressions'
import { getActionExpressionContext } from '../../entities/action/lib/expression-context'
import { getActionParentUuids } from '../../entities/action/lib/graph'
import { getNodeCode } from '../../entities/action/lib/node-code'
import { problemKeys, readProblem } from '../../entities/problem/api/problems'
import { PROBLEM_CITATION_RULE_LABELS } from '../../entities/problem/model/types'
import type { CitationInput } from '../../features/action/api/commands'
import { expressionStanceKeys, listExpressionStances, type ExpressionStanceList } from '../../features/expression-stance/api/stances'
import { applyStancePrefill, findUserExpressionStance } from '../../features/expression-stance/model/rules'
import { useGeneration } from '../../features/action-generation/model/useGeneration'
import type { GenerateInput, GenerationRequest, GenerationView } from '../../features/action-generation/api/generation'
import { HelpPopover } from '../../shared/ui/help/HelpPopover'
import { useToast } from '../../shared/ui/toast/useToast'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'
import { WorkspaceFrame } from './WorkspaceFrame'
import { DefaultEffectGuide } from './DefaultEffectGuide'
import { useCloudDraft } from '../../features/draft/model/useCloudDraft'
import type { DraftScope } from '../../entities/draft/api/drafts'
import { LocalDraftControls } from '../../shared/ui/LocalDraftControls'
import { appendWorkspaceError, appendWorkspaceNotice, createWorkspaceView, isExpressionWorkspaceDraft, normalizeGenerationRequest, reconcileWorkspaceDraft, type ExpressionWorkspaceDraft } from './model/workspace-draft'
import { BusinessRequestError } from '../../shared/api/errors'

type DraftCitation = CitationInput & { source: ActionNode; touched?: boolean }

function buildInitialCitations(node: ActionNode, actions: ActionNode[]): DraftCitation[] {
  const byId = new Map(actions.map((item) => [item.uuid, item]))
  return (node.citations ?? []).flatMap((citation) => {
    const source = byId.get(citation.sourceUuid)
    if (!source) return []
    return [{
      sourceUuid: source.uuid,
      version: source.version ?? citation.sourceVersion,
      source,
      stance: citation.stance,
      opinion: citation.opinion ?? '',
      touched: true,
    }]
  })
}

/** 使用独立 AI 对话生成或修改表达，并选择本条表达引用的已有表达；行动事实在此只读。 */
export function ExpressionWorkspace({ node, draftScope, problemUuid, actions, profileName, profileUuid, profile, users = [], onBack, onConfirm }: {
  node: ActionNode & { version: number }
  draftScope?: DraftScope
  problemUuid?: string
  actions: ActionNode[]
  profileName: string
  profileUuid: string
  profile?: UserProfile
  users?: UserProfile[]
  onBack: () => void
  onConfirm: (input: NonNullable<GenerationView['updateExpression']>) => boolean | Promise<boolean>
}) {
  const queryClient = useQueryClient()
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])
  const { generate } = useGeneration()
  const effectiveExpression = getActionExpression(actions, node.uuid)
  const hasPublishedExpression = Boolean(node.expressionMarkdown?.trim())
  const expression = { markdown: node.expressionMarkdown || '' }
  const currentTitle = effectiveExpression.sourceNode?.expressionTitle || node.expressionTitle || ''
  const [expressionTitle, setExpressionTitle] = useState(currentTitle)
  const [citations, setCitations] = useState<DraftCitation[]>(() => buildInitialCitations(node, actions))
  const [selectedSource, setSelectedSource] = useState('')

  const descendants = useMemo(() => {
    const outgoing = new Map<string, string[]>()
    for (const item of actions) {
      for (const parentUuid of getActionParentUuids(item)) {
        outgoing.set(parentUuid, [...(outgoing.get(parentUuid) ?? []), item.uuid])
      }
    }
    const seen = new Set<string>()
    const queue = [node.uuid]
    while (queue.length) {
      const cur = queue.shift()!
      if (seen.has(cur)) continue
      seen.add(cur)
      queue.push(...(outgoing.get(cur) ?? []))
    }
    return seen
  }, [actions, node.uuid])

  const candidates = actions.filter((item) => item.uuid !== node.uuid
    && !descendants.has(item.uuid)
    && Boolean(item.expressionMarkdown?.trim())
    && !citations.some((citation) => citation.sourceUuid === item.uuid))

  const problemQuery = useQuery({
    queryKey: problemKeys.detail(problemUuid ?? ''),
    queryFn: ({ signal }) => readProblem(problemUuid!, signal),
    enabled: Boolean(problemUuid),
  })
  const respondingProblem = problemQuery.data
  const requiredCitationNode = respondingProblem?.requiredCitationNodeUuid
    ? actions.find((item) => item.uuid === respondingProblem.requiredCitationNodeUuid)
    : undefined

  const citationInputs = useMemo<CitationInput[]>(() => citations.map(({ sourceUuid, version, stance, opinion }) => ({
    sourceUuid,
    version,
    stance: stance ?? 'adopt',
    opinion: opinion.trim(),
  })), [citations])
  const initialCitationsSnapshot = useMemo(() => JSON.stringify(buildInitialCitations(node, actions).map(({ sourceUuid, version, stance, opinion }) => ({
    sourceUuid,
    version,
    stance: stance ?? 'adopt',
    opinion: opinion.trim(),
  }))), [node, actions])
  const citationsSnapshot = JSON.stringify(citationInputs)
  const citationsValid = citations.every((citation) => Boolean(citation.opinion.trim()))
  const citationsChanged = citationsSnapshot !== initialCitationsSnapshot

  const context = useMemo(() => getActionExpressionContext(actions, node.uuid), [actions, node.uuid])
  // 当前事实、文档、引用或对话变化都会让旧生成结果失效；草稿保留，但需再对话才能保存。
  const contextSignature = JSON.stringify({ context, version: node.version, expression: node.expressionMarkdown ?? '', citations: citationInputs })
  const initialMessages: ActionExpressionMessage[] = node.expressionConversation ?? []
  const local = useCloudDraft<ExpressionWorkspaceDraft>({
    scope: draftScope,
    initialValue: { messages: initialMessages, input: '', generated: false, contextSignature, view: createWorkspaceView() },
    validate: isExpressionWorkspaceDraft,
    restore: (saved) => reconcileWorkspaceDraft({ ...saved, generationRequest: normalizeGenerationRequest(saved.generationRequest) }, contextSignature),
    hasContent: (value) => Boolean(value.input || value.draftDocument !== undefined || JSON.stringify(value.messages) !== JSON.stringify(initialMessages)),
  })
  const { messages, input, draftDocument, generated, generation, generationRequest } = local.value
  const update = (patch: Partial<ExpressionWorkspaceDraft>) => local.update((current) => ({ ...current, ...patch }))
  const fillPhrase = (phrase: string) => update({ input: phrase, view: { ...local.value.view, tab: 'conversation' } })
  // ?? 只对 null／undefined 回退；生成空字符串是用户清空表达的有效选择，不能回退旧正文。
  const document = draftDocument ?? expression.markdown
  const [sending, setSending] = useState(false)
  const [saving, setSaving] = useState(false)
  const { showToast } = useToast()
  const canEdit = canEditActionExpression(actions, node.uuid) && node.authorUuid === profileUuid
  const titleChanged = expressionTitle.trim() !== currentTitle.trim()
  const canSave = local.ready && canEdit && generated && Boolean(generation?.updateExpression) && local.value.contextSignature === contextSignature && !sending && !saving && (document.trim() !== expression.markdown.trim() || titleChanged || citationsChanged)
  const expressionStatus = !document.trim() ? '暂无表达' : draftDocument !== undefined ? '本次对话更新' : undefined
  const workspaceStatus: { text: string; tone: 'muted' | 'signal' | 'warning' | 'coral' } = !canEdit ? { text: '不可修改', tone: 'coral' }
    : sending ? { text: '正在整理…', tone: 'muted' }
      : saving ? { text: '正在保存…', tone: 'muted' }
        : !document.trim() ? { text: '尚未生成', tone: 'muted' }
          : generated ? { text: '草稿已生成', tone: 'muted' }
            : draftDocument !== undefined ? { text: '本轮未完成', tone: 'coral' }
              : { text: '已发布', tone: 'muted' }

  const addCitation = (sourceUuid: string) => {
    const target = actions.find((item) => item.uuid === sourceUuid)
    if (!target || !target.version) return
    const cached = queryClient.getQueryData<ExpressionStanceList>(expressionStanceKeys.list(target.uuid))
    const prefill = findUserExpressionStance(cached, profileUuid)
    setCitations((current) => [
      ...current,
      {
        sourceUuid: target.uuid,
        version: target.version!,
        source: target,
        stance: prefill?.stance ?? 'adopt',
        opinion: prefill?.opinion ?? '',
        touched: false,
      },
    ])
    setSelectedSource('')
    if (cached) return
    void queryClient.fetchQuery({
      queryKey: expressionStanceKeys.list(target.uuid),
      queryFn: ({ signal }) => listExpressionStances(target.uuid, signal),
    }).then((list) => {
      if (!mountedRef.current) return
      const nextPrefill = findUserExpressionStance(list, profileUuid)
      if (!nextPrefill) return
      setCitations((current) => applyStancePrefill(current, target.uuid, nextPrefill))
    }).catch(() => {})
  }
  const changeCitation = (sourceUuid: string, patch: Partial<CitationInput>) => {
    setCitations((current) => current.map((citation) => citation.sourceUuid === sourceUuid ? { ...citation, ...patch, touched: true } : citation))
  }
  const removeCitation = (sourceUuid: string) => setCitations((current) => current.filter((citation) => citation.sourceUuid !== sourceUuid))

  const prefilledProblemRef = useRef('')
  useEffect(() => {
    const targetUuid = respondingProblem?.requiredCitationNodeUuid
    if (!problemUuid || !targetUuid || !local.ready) return
    const key = `${problemUuid}:${targetUuid}`
    if (prefilledProblemRef.current === key) return
    prefilledProblemRef.current = key
    const target = actions.find((item) => item.uuid === targetUuid)
    if (!target || !target.version || target.uuid === node.uuid || descendants.has(target.uuid) || !target.expressionMarkdown?.trim()) {
      return
    }
    const cached = queryClient.getQueryData<ExpressionStanceList>(expressionStanceKeys.list(target.uuid))
    const prefill = findUserExpressionStance(cached, profileUuid)
    setCitations((current) => {
      if (current.some((citation) => citation.sourceUuid === target.uuid)) return current
      return [
        ...current,
        {
          sourceUuid: target.uuid,
          version: target.version!,
          source: target,
          stance: prefill?.stance ?? 'adopt',
          opinion: prefill?.opinion ?? '',
          touched: false,
        },
      ]
    })
    if (cached) return
    void queryClient.fetchQuery({
      queryKey: expressionStanceKeys.list(target.uuid),
      queryFn: ({ signal }) => listExpressionStances(target.uuid, signal),
    }).then((list) => {
      if (!mountedRef.current) return
      const nextPrefill = findUserExpressionStance(list, profileUuid)
      if (!nextPrefill) return
      setCitations((current) => applyStancePrefill(current, target.uuid, nextPrefill))
    }).catch(() => {})
  }, [actions, descendants, local.ready, node.uuid, problemUuid, profileUuid, queryClient, respondingProblem?.requiredCitationNodeUuid])

  const viewingDocument = local.value.view.tab === 'expression'
  const applyGeneration = (result: GenerationView) => {
    update({ generation: result })
    if (result.status !== 'succeeded' || !result.draft || !result.updateExpression) throw new Error(result.status === 'pending' ? '仍在整理，请稍后重试读取结果' : '整理失败，请重新发送')
    const draft = result.draft
    if (draft.expression.mode === 'inherit') throw new Error('表达没有变化，请说明想调整的内容')
    if (draft.expression.mode === 'update' && draft.expression.title?.trim()) setExpressionTitle(draft.expression.title.trim())
    local.update((current) => ({
      ...current,
      generation: result,
      draftDocument: draft.expression.mode === 'update' ? draft.expression.markdown : '',
      generated: true,
      contextSignature,
      messages: [...current.messages, { id: 'expression-ai-' + result.generationUuid, speaker: 'ai', body: draft.reply, model: result.model }],
    }))
  }
  const applyGenerationRef = useRef(applyGeneration)
  applyGenerationRef.current = applyGeneration
  const generateRef = useRef(generate)
  const updateRef = useRef(local.update)
  generateRef.current = generate
  updateRef.current = local.update
  const resumedRequest = useRef<string | undefined>(undefined)
  // 离开页面会中止浏览器请求，但服务端继续处理；回到草稿时用同一幂等键恢复结果。
  useEffect(() => {
    if (!local.ready || generated || sending || saving || !generationRequest || !canEdit) return
    if (generation?.status === 'succeeded' || generation?.status === 'failed' || resumedRequest.current === generationRequest.key) return
    resumedRequest.current = generationRequest.key
    setSending(true)
    void generateRef.current(generationRequest).then((result) => { applyGenerationRef.current(result) }).catch((error) => {
      const business = error instanceof BusinessRequestError && error.kind === 'business'
      const append = business ? appendWorkspaceNotice : appendWorkspaceError
      updateRef.current((current) => ({ ...current, generationRequest: business ? undefined : current.generationRequest, messages: append(current.messages, (hasPublishedExpression ? '暂时无法修改表达：' : '暂时无法生成表达：') + (error instanceof Error ? error.message : '请求失败，请稍后重试。')) }))
    }).finally(() => { setSending(false) })
  }, [canEdit, generated, generation?.status, generationRequest, hasPublishedExpression, local.ready, saving, sending])

  const send = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const clean = input.trim()
    if (!local.ready || !clean || sending || saving || !canEdit || !context) return
    if (!citationsValid) {
      showToast({ kind: 'warning', message: '请先在「引用表达」中为每条引用填写观点' })
      return
    }
    const savedMessages = messages.filter(isConversationMessage)
    const next = [...savedMessages, { id: `expression-user-${Date.now()}`, speaker: 'user' as const, body: clean, authorUuid: profileUuid }]
    const requestInput: GenerateInput = {
      mode: 'expression',
      graphUuid: node.graphUuid,
      nodeUuid: node.uuid,
      expectedVersion: node.version,
      messages: [clean],
      citations: citationInputs,
      conversationUuid: generation?.conversationUuid,
      currentDocument: document,
    }
    const request: GenerationRequest = !generated && generationRequest && generation?.status !== 'failed' && JSON.stringify(generationRequest.input) === JSON.stringify(requestInput)
      ? generationRequest : { key: crypto.randomUUID(), input: requestInput }
    update({ messages: next, input: '', generated: false, generationRequest: request })
    setSending(true)
    try {
      applyGeneration(await generate(request))
    } catch (error) {
      const business = error instanceof BusinessRequestError && error.kind === 'business'
      const append = business ? appendWorkspaceNotice : appendWorkspaceError
      local.update((current) => ({ ...current, messages: append(current.messages, (hasPublishedExpression ? '暂时无法修改表达：' : '暂时无法生成表达：') + (error instanceof Error ? error.message : '请求失败，请稍后重试。')), input: clean }))
    } finally {
      setSending(false)
    }
  }

  const conversation: ActionExpressionMessage[] = messages.map((message) => ({ ...message, authorUuid: message.authorUuid ?? profileUuid }))
  const citationsPanel = (
    <div className="grid gap-4">
      {respondingProblem && (
        <div className="rounded-lg border border-signal/35 bg-signal-soft/50 px-3.5 py-2.5 text-xs leading-5 text-ink">
          <div className="font-medium text-signal">
            正在回应问题「{respondingProblem.title}」（{PROBLEM_CITATION_RULE_LABELS[respondingProblem.citationRule]}）
          </div>
          {requiredCitationNode && (
            <p className="mt-1 text-muted">
              已为你预填必引节点 {getNodeCode(requiredCitationNode)}，请补充引用观点后由 AI 生成表达；发布后将自动提交 AI 评审。
            </p>
          )}
        </div>
      )}
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-ink"><Link2 size={15} />引用已有表达 <span className="text-xs font-normal text-muted">可选</span></h3>
        <span className="text-xs text-muted">{citations.length} 条</span>
      </div>
      <p className="text-xs leading-5 text-muted">表达可以引用图内本人或其他作者的已有表达，AI 会对照这些观点推理你的表达；修改引用后请再让 AI 整理一轮再发布。</p>
      {!citationsValid && <p className="text-xs text-coral">每条已选引用都必须填写观点。</p>}
      {citations.map((citation) => (
        <div className="grid gap-2 rounded-lg border border-line bg-surface p-3" key={citation.sourceUuid}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted">{getNodeCode(citation.source)} · {citation.source.expressionTitle || getMarkdownSummary(citation.source.expressionMarkdown ?? '') || '表达'}</span>
            <div className="flex items-center gap-2">
              <select className="rounded border border-line bg-paper px-2 py-1 text-xs" value={citation.stance ?? 'adopt'} onChange={(event) => changeCitation(citation.sourceUuid, { stance: event.target.value as CitationInput['stance'] })} title="引用态度" disabled={!canEdit || sending || saving}>
                <option value="adopt">认可</option><option value="doubt">质疑</option><option value="reject">反对</option>
              </select>
              <button className="icon-button" type="button" onClick={() => removeCitation(citation.sourceUuid)} title="移除引用" disabled={!canEdit || sending || saving}><Trash2 size={15} /></button>
            </div>
          </div>
          <textarea className="min-h-16 max-h-36 overflow-y-auto rounded border border-line bg-paper px-2 py-1.5 text-xs leading-5" maxLength={500} value={citation.opinion} disabled={!canEdit || sending || saving} placeholder={citation.stance === 'reject' ? '说明反对这条表达的观点（必填）' : citation.stance === 'doubt' ? '说明质疑这条表达的观点（必填）' : '说明认可这条表达的观点（必填）'} onChange={(event) => changeCitation(citation.sourceUuid, { opinion: event.target.value })} title="引用观点" />
        </div>
      ))}
      {candidates.length > 0 && canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <select className="min-w-0 flex-1 rounded border border-line bg-surface px-2 py-2 text-xs" value={selectedSource} onChange={(event) => addCitation(event.target.value)} title="添加引用" disabled={sending || saving}>
            <option value="">选择图内已有表达</option>
            {candidates.map((item) => <option key={item.uuid} value={item.uuid}>{getNodeCode(item)} · {item.expressionTitle || getMarkdownSummary(item.expressionMarkdown ?? '')}</option>)}
          </select>
          <span className="inline-flex items-center gap-1 text-xs text-muted"><Plus size={14} />添加</span>
        </div>
      )}
      {candidates.length === 0 && citations.length === 0 && <p className="text-xs text-muted">当前没有可引用的已有表达。</p>}
    </div>
  )

  return (
    <WorkspaceFrame
      title={hasPublishedExpression ? '修改表达' : '生成表达'}
      tabs={['conversation', 'citations', 'expression', 'guide']}
      view={local.value.view}
      onViewChange={(view) => update({ view })}
      restoring={!local.ready}
      draftControls={<LocalDraftControls status={local.status} hasDraft={local.hasDraft} disabled={sending || saving || !local.ready} onDiscard={local.discard} />}
      help={<HelpPopover name="expression-workspace" />}
      context={{ label: `节点 ${getNodeCode(node)}`, facts: context?.facts.filter((fact) => fact.number !== node.number) ?? [] }}
      starterHint="基于这些行动，你想让别人看到你对什么感兴趣、持什么态度？"
      messages={conversation.filter((message) => message.id !== 'welcome')}
      profileName={profileName}
      profile={profile}
      users={users}
      defaultAuthorUuid={profileUuid}
      status={workspaceStatus}
      input={input}
      inputLabel="表达对话内容"
      placeholder="说说想保留或调整的看法，或“给我一个默认效果的表达”"
      sending={sending}
      fallbackAIName={generation?.model}
      disabled={saving || !local.ready || !canEdit}
      onInputChange={(input) => update({ input })}
      onSend={send}
      onBack={onBack}
      action={{ markdown: node.objectiveMarkdown ?? node.markdown, images: node.images, status: '只读', empty: '暂无行动记录' }}
      citationsPanel={citationsPanel}
      citationsBadge={citations.length}
      expression={{ markdown: document, images: [], status: expressionStatus, empty: '暂无表达' }}
      guide={<DefaultEffectGuide workspace="expression" onUse={fillPhrase} />}
      footer={viewingDocument ? (
        <div className="flex w-full items-center gap-3">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-muted">表达标题
            <input className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-1.5 text-xs text-ink outline-none focus:border-signal" maxLength={32} value={expressionTitle} onChange={(event) => setExpressionTitle(event.target.value)} placeholder="不填则按首行生成" title="表达标题，最多 32 字" />
          </label>
          <button
            className="primary-button"
            type="button"
            disabled={!canSave}
            onClick={async () => {
              if (!canSave) return
              setSaving(true)
              try {
                if (!generation?.updateExpression || !await onConfirm({ ...generation.updateExpression, expressionTitle: expressionTitle.trim() })) {
                  showToast({ kind: 'error', message: hasPublishedExpression ? '节点状态已变化，无法保存表达' : '节点状态已变化，无法发布表达' })
                  return
                }
                local.remove()
              } catch (error) {
                showToast({ kind: 'error', message: error instanceof Error ? error.message : (hasPublishedExpression ? '保存失败，请重试' : '发布失败，请重试') })
              } finally {
                setSaving(false)
              }
            }}
          >
            <Check size={15} />{saving ? (hasPublishedExpression ? '保存中…' : '发布中…') : (hasPublishedExpression ? '保存表达' : '发布表达')}
          </button>
        </div>
      ) : undefined}
    />
  )
}

function isConversationMessage(message: ChatMessage): boolean { return message.id !== 'welcome' && !message.id.startsWith('error-') }
