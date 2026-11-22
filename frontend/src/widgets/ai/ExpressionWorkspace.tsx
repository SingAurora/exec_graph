import { Check } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react'
import type { ActionExpressionMessage, ActionNode } from '../../entities/action/model/types'
import type { ChatMessage } from '../../shared/model/content'
import type { UserProfile } from '../../entities/profile/model/types'
import { canEditActionExpression, getActionExpression } from '../../entities/action/lib/expressions'
import { getActionExpressionContext } from '../../entities/action/lib/expression-context'
import { getActionSourceAgreements } from '../../entities/action/lib/references'
import { useGeneration } from '../../features/action-generation/model/useGeneration'
import { getNodeDocuments } from '../../features/action-generation/api/generation'
import type { GenerateInput, GenerationRequest, GenerationView } from '../../features/action-generation/api/generation'
import { HelpPopover } from '../../shared/ui/help/HelpPopover'
import { useToast } from '../../shared/ui/toast/useToast'
import { WorkspaceFrame } from './WorkspaceFrame'
import { DefaultEffectGuide } from './DefaultEffectGuide'
import { ExpressionAgreements } from './ExpressionAgreements'
import { useCloudDraft } from '../../features/draft/model/useCloudDraft'
import type { DraftScope } from '../../entities/draft/api/drafts'
import { LocalDraftControls } from '../../shared/ui/LocalDraftControls'
import { appendWorkspaceError, appendWorkspaceNotice, createWorkspaceView, isExpressionWorkspaceDraft, normalizeGenerationRequest, reconcileWorkspaceDraft, type ExpressionWorkspaceDraft } from './model/workspace-draft'
import { BusinessRequestError } from '../../shared/api/errors'

/** 使用独立对话修改表达；行动事实和约定在此只读，不创建新行动。 */
export function ExpressionWorkspace({ node, draftScope, actions, profileName, profileUuid, profile, users = [], contextGuide, onBack, onConfirm, onPublishDraft }: {
  node: ActionNode & { version: number }
  draftScope?: DraftScope
  actions: ActionNode[]
  profileName: string
  profileUuid: string
  profile?: UserProfile
  users?: UserProfile[]
  contextGuide?: string
  onBack: () => void
  onConfirm: (input: NonNullable<GenerationView['updateExpression']>) => boolean | Promise<boolean>
  onPublishDraft?: () => Promise<boolean>
}) {
  const { generate } = useGeneration()
  const [initialDraft, setInitialDraft] = useState('')
  useEffect(() => {
    if (node.authorUuid !== profileUuid) return
    let active = true
    void getNodeDocuments(node.uuid).then((documents) => {
      const document = documents.find((item) => item.kind === 'expression')
      const draft = document?.status === 'draft' ? document.draftMarkdown?.trim() : undefined
      if (active && draft) setInitialDraft(draft)
    }).catch(() => undefined)
    return () => { active = false }
  }, [node.uuid, node.authorUuid, profileUuid])
  const effectiveExpression = getActionExpression(actions, node.uuid)
  const expression = { markdown: initialDraft || node.expressionMarkdown || '' }
  const currentTitle = effectiveExpression.sourceNode?.expressionTitle || node.expressionTitle || ''
  const [expressionTitle, setExpressionTitle] = useState(currentTitle)
  const context = useMemo(() => getActionExpressionContext(actions, node.uuid), [actions, node.uuid])
  // 当前事实、文档或对话变化都会让旧生成结果失效；草稿保留，但需再对话才能保存。
  const contextSignature = JSON.stringify({ context, version: node.version, guide: contextGuide, expression: node.expressionMarkdown ?? '',
    sourceAgreements: getActionSourceAgreements(actions, node.uuid).map((reference) => [reference.source.uuid, reference.agreement.markdown]),
    downstreamAgreement: node.agreementMarkdown ?? '' })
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
  const canEdit = canEditActionExpression(actions, node.uuid)
  const canPublishExistingDraft = local.ready && canEdit && Boolean(initialDraft) && Boolean(onPublishDraft) && !sending && !saving && document.trim() === expression.markdown.trim()
  const titleChanged = expressionTitle.trim() !== currentTitle.trim()
  const canSave = canPublishExistingDraft || (local.ready && canEdit && generated && Boolean(generation?.updateExpression) && local.value.contextSignature === contextSignature && !sending && !saving && (document.trim() !== expression.markdown.trim() || titleChanged))
  const expressionStatus = !document.trim() ? '尚未发布表达' : draftDocument !== undefined ? '本次对话更新' : undefined
  const workspaceStatus: { text: string; tone: 'muted' | 'signal' | 'warning' | 'coral' } = !canEdit ? { text: '不可修改', tone: 'coral' }
    : sending ? { text: '正在整理…', tone: 'muted' }
      : saving ? { text: '正在保存…', tone: 'muted' }
        : !document.trim() ? { text: '尚未生成', tone: 'muted' }
          : canPublishExistingDraft ? { text: '待发布', tone: 'signal' }
            : generated ? { text: '草稿已生成', tone: 'muted' }
              : draftDocument !== undefined ? { text: '本轮未完成', tone: 'coral' }
                : initialDraft ? { text: '待发布', tone: 'signal' }
                  : { text: '已发布', tone: 'muted' }

  const viewingDocument = local.value.view.tab === 'expression'
  const applyGeneration = (result: GenerationView) => {
    update({ generation: result })
    if (result.status !== 'succeeded' || !result.draft || !result.updateExpression) throw new Error(result.status === 'pending' ? '仍在整理，请稍后重试读取结果' : '整理失败，请重新发送')
    const draft = result.draft
    if (draft.expression.mode === 'inherit') throw new Error('表达没有变化，请说明想调整的内容')
    if (draft.expression.mode === 'update' && draft.expression.title?.trim()) setExpressionTitle(draft.expression.title.trim())
    local.update((current) => ({ ...current, generation: result, draftDocument: draft.expression.mode === 'update' ? draft.expression.markdown : '', generated: true, contextSignature,
      messages: [...current.messages, { id: 'expression-ai-' + result.generationUuid, speaker: 'ai', body: draft.reply, model: result.model }] }))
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
      updateRef.current((current) => ({ ...current, generationRequest: business ? undefined : current.generationRequest, messages: append(current.messages, '暂时无法更新表达：' + (error instanceof Error ? error.message : '请求失败，请稍后重试。')) }))
    }).finally(() => { setSending(false) })
  }, [canEdit, generated, generation?.status, generationRequest, local.ready, saving, sending])
  const send = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const clean = input.trim()
    if (!local.ready || !clean || sending || saving || !canEdit || !context) return
    const savedMessages = messages.filter(isConversationMessage)
    const next = [...savedMessages, { id: `expression-user-${Date.now()}`, speaker: 'user' as const, body: clean, authorUuid: profileUuid }]
    const requestInput: GenerateInput = { mode: 'expression', graphUuid: node.graphUuid, nodeUuid: node.uuid, expectedVersion: node.version, messages: [clean],
      conversationUuid: generation?.conversationUuid, mergedParentUuids: [], sourceVersions: [], agreement: { mode: 'inherit' }, currentDocument: document }
    const request: GenerationRequest = !generated && generationRequest && generation?.status !== 'failed' && JSON.stringify(generationRequest.input) === JSON.stringify(requestInput)
      ? generationRequest : { key: crypto.randomUUID(), input: requestInput }
    update({ messages: next, input: '', generated: false, generationRequest: request })
    setSending(true)
    try {
      applyGeneration(await generate(request))
    } catch (error) {
      const business = error instanceof BusinessRequestError && error.kind === 'business'
      const append = business ? appendWorkspaceNotice : appendWorkspaceError
      local.update((current) => ({ ...current, messages: append(current.messages, '暂时无法更新表达：' + (error instanceof Error ? error.message : '请求失败，请稍后重试。')), input: clean }))
    } finally {
      setSending(false)
    }
  }

  const conversation: ActionExpressionMessage[] = messages.map((message) => ({ ...message, authorUuid: message.authorUuid ?? profileUuid }))

  return (
    <WorkspaceFrame title="梳理表达"
      tabs={['conversation', 'expression', 'guide']}
      view={local.value.view} onViewChange={(view) => update({ view })} restoring={!local.ready}
      draftControls={<LocalDraftControls status={local.status} hasDraft={local.hasDraft} disabled={sending || saving || !local.ready} onDiscard={local.discard} />}
      help={<HelpPopover title="表达的背景">
          <p>本次对话带入整条支链的行动事实、有效表达与来源约定。其他分支不属于已知事实，行动对话也与本对话分开保存。</p>
          <p>只更新当前节点的表达，行动与约定保持原样。表达面向其他用户，写兴趣、态度和有依据的判断，不必按时间复述行动。要清空表达，可在对话中说明；确认保存后生效。</p><p>想要低负担默认稿时，直接说“给我一个默认效果的表达”。</p>
        </HelpPopover>}
      context={{ label: `节点 #${node.number}`, facts: context?.facts.filter((fact) => fact.number !== node.number) ?? [] }}
      starterHint="基于这些行动，你想让别人看到你对什么感兴趣、持什么态度？" messages={conversation.filter((message) => message.id !== 'welcome')} profileName={profileName} profile={profile} users={users} defaultAuthorUuid={profileUuid} status={workspaceStatus}
      input={input} inputLabel="表达对话内容" placeholder="说说想保留或调整的看法，或“给我一个默认效果的表达”" sending={sending} fallbackAIName={generation?.model} disabled={saving || !local.ready || !canEdit}
      onInputChange={(input) => update({ input })} onSend={send} onBack={onBack}
      action={{ markdown: node.objectiveMarkdown ?? node.markdown, images: node.images, status: '只读', empty: '暂无行动记录' }}
      expression={{ markdown: document, images: [], status: expressionStatus, empty: '暂无表达' }}
      guide={<DefaultEffectGuide workspace="expression" onUse={fillPhrase} />}
      agreement={<ExpressionAgreements node={node} actions={actions} />}
      footer={viewingDocument ? <div className="flex w-full items-center gap-3">
        <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-muted">表达标题
          <input className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-1.5 text-xs text-ink outline-none focus:border-signal" maxLength={32} value={expressionTitle} onChange={(event) => setExpressionTitle(event.target.value)} placeholder="不填则按首行生成" title="表达标题，最多 32 字" />
        </label>
        <button className="primary-button" type="button" disabled={!canSave} onClick={async () => {
              if (!canSave) return
              setSaving(true)
              try {
                if (canPublishExistingDraft) {
                  if (!onPublishDraft || !await onPublishDraft()) { showToast({ kind: 'error', message: '节点状态已变化，无法发布表达' }); return }
                  local.remove()
                  return
                }
                if (!generation?.updateExpression || !await onConfirm({ ...generation.updateExpression, expressionTitle: expressionTitle.trim() })) { showToast({ kind: 'error', message: '节点状态已变化，无法发布表达' }); return }
                local.remove()
              } catch (error) { showToast({ kind: 'error', message: error instanceof Error ? error.message : '发布失败，请重试' }) }
              finally { setSaving(false) }
        }}><Check size={15} />{saving ? '发布中…' : '发布表达'}</button>
      </div> : undefined} />
  )
}

function isConversationMessage(message: ChatMessage): boolean { return message.id !== 'welcome' && !message.id.startsWith('error-') }
