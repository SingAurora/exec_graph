import { Check } from 'lucide-react'
import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import type { ActionExpressionContext, ActionNode } from '../../entities/action/model/types'
import { getActionContinuationContext } from '../../entities/action/lib/continuation'
import { useGeneration } from '../../features/action-generation/model/useGeneration'
import { DraftImages } from '../../features/media-upload/ui/DraftImages'
import { placeGenerationImages, type GenerateInput, type GenerationRequest, type GenerationView } from '../../features/action-generation/api/generation'
import type { CreateActionInput } from '../../features/action/api/commands'
import type { ChatMessage, PostImage } from '../../shared/model/content'
import type { UserProfile } from '../../entities/profile/model/types'
import { HelpPopover } from '../../shared/ui/help/HelpPopover'
import { WorkspaceFrame } from './WorkspaceFrame'
import { useCloudDraft } from '../../features/draft/model/useCloudDraft'
import type { DraftScope } from '../../entities/draft/api/drafts'
import { LocalDraftControls } from '../../shared/ui/LocalDraftControls'
import { BusinessRequestError } from '../../shared/api/errors'
import { DefaultEffectGuide } from './DefaultEffectGuide'
import { appendWorkspaceError, appendWorkspaceNotice, createWorkspaceView, isActionWorkspaceDraft, normalizeGenerationRequest, pendingReportsForRestore, reconcileWorkspaceDraft, type ActionWorkspaceDraft } from './model/workspace-draft'

type ActionWorkspaceProps = {
  graphUuid: string
  profileName: string
  profile?: UserProfile
  draftScope?: DraftScope
  hasParent: boolean
  inheritedExpression?: string
  inheritedExpressionImages?: PostImage[]
  sourceNodeUuid?: string
  sourceNodeNumber?: number
  actions?: (ActionNode & { version?: number })[]
  historyFacts?: ActionExpressionContext['facts']
  initialDocument?: string
  initialMessages?: ChatMessage[]
  onBack: () => void
  onConfirm: (input: CreateActionInput) => boolean | Promise<boolean>
}

/** 行动发布工作区：同一条 AI 对话整理行动事实与表达，并记录引用态度。 */
export function ActionWorkspace({ graphUuid, profileName, profile, draftScope, hasParent, inheritedExpression = '', inheritedExpressionImages = [], sourceNodeUuid, sourceNodeNumber, actions, historyFacts = [], initialDocument = '', initialMessages, onBack, onConfirm }: ActionWorkspaceProps) {
  const { generate, chat } = useGeneration()
  const [extraCitationIds, setExtraCitationIds] = useState<string[]>([])
  // 背景签名用于判断草稿是否仍对应当前引用事实；来源变化后必须再对话核实，不能直接发布旧结果。
  const signatureFor = (mergedIds: string[]) => {
    const context = actions && sourceNodeUuid ? getActionContinuationContext(actions, sourceNodeUuid, mergedIds) : undefined
    return JSON.stringify({ sourceNodeUuid, mergedIds, extraCitationIds, inheritedExpression,
      facts: context?.facts ?? historyFacts, sources: context?.sources.map(({ node }) => [node.uuid, actions?.find((item) => item.uuid === node.uuid)?.version]) })
  }
  // 对话、文档和预览位置作为一份本地草稿保存；恢复完成前禁止编辑，避免初始空值覆盖旧草稿。
  const local = useCloudDraft<ActionWorkspaceDraft>({
    scope: draftScope,
    initialValue: { messages: initialMessages ?? [], pendingReports: [], input: '', document: initialDocument,
      details: { title: '', description: '', points: [], note: '' }, generated: Boolean(initialDocument),
      expression: { mode: hasParent ? 'inherit' : 'clear', markdown: '' }, mergedParentUuids: [], sourcesChanged: false, imagePlacementPending: false, contextSignature: signatureFor([]), view: createWorkspaceView() },
    validate: isActionWorkspaceDraft,
    restore: (saved) => {
      const generationRequest = normalizeGenerationRequest(saved.generationRequest)
      const normalized = { ...saved, generationRequest, pendingReports: [], input: saved.input || pendingReportsForRestore(saved).join('\n\n'), mergedParentUuids: [] }
      const restored = reconcileWorkspaceDraft(normalized, signatureFor(normalized.mergedParentUuids))
      return restored === normalized ? normalized : { ...restored, sourcesChanged: true }
    },
    hasContent: (value) => Boolean(value.input || value.document || value.messages.some(isSavedMessage) || value.images?.length),
  })
  const { messages, input, document, images = [], imagePlacementPending = false, generated, mergedParentUuids, sourcesChanged, generation, generationRequest } = local.value
  const update = (patch: Partial<ActionWorkspaceDraft>) => local.update((current) => ({ ...current, ...patch }))
  const [citationChoices, setCitationChoices] = useState<Record<string, { stance: 'adopt' | 'doubt' | 'reject'; opinion: string }>>({})
  const citationFor = (sourceUuid: string) => citationChoices[sourceUuid] ?? { stance: 'adopt' as const, opinion: '' }
  const changeCitation = (sourceUuid: string, patch: Partial<{ stance: 'adopt' | 'doubt' | 'reject'; opinion: string }>) => {
    setCitationChoices((current) => {
      const previous = current[sourceUuid] ?? { stance: 'adopt' as const, opinion: '' }
      return { ...current, [sourceUuid]: { ...previous, ...patch } }
    })
  }
  const fillPhrase = (phrase: string) => update({ input: phrase, view: { ...local.value.view, tab: 'conversation' } })
  const signatureForRef = useRef(signatureFor)
  const updateRef = useRef(update)
  signatureForRef.current = signatureFor
  updateRef.current = update
  const [sending, setSending] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [composerMode, setComposerMode] = useState<'conversation' | 'image'>('conversation')
  const [publishError, setPublishError] = useState('')
  const changeImages = (next: PostImage[]) => { update({ images: next, imagePlacementPending: next.length > 0 || Boolean(generation?.draft?.images?.length) }); setPublishError('') }
  const continuation = actions && sourceNodeUuid ? getActionContinuationContext(actions, sourceNodeUuid, mergedParentUuids) : undefined
  const knownFacts = continuation?.facts ?? historyFacts
  const parentNode = actions?.find((node) => node.uuid === sourceNodeUuid)
  const directSources = continuation?.sources.map(({ node }) => ({ sourceUuid: node.uuid, nodeNumber: node.number, authorUuid: node.authorUuid, markdown: node.objectiveMarkdown ?? node.markdown }))
    ?? (hasParent && sourceNodeUuid && sourceNodeNumber !== undefined ? [{ sourceUuid: sourceNodeUuid, nodeNumber: sourceNodeNumber, authorUuid: parentNode?.authorUuid, markdown: parentNode?.objectiveMarkdown ?? parentNode?.markdown ?? '' }] : [])
  const extraSources = extraCitationIds.flatMap((uuid) => {
    const node = actions?.find((item) => item.uuid === uuid)
    return node ? [{ sourceUuid: node.uuid, nodeNumber: node.number, authorUuid: node.authorUuid, title: node.expressionTitle ?? '', markdown: node.expressionMarkdown ?? '' }] : []
  })
  const allSources = [...directSources, ...extraSources]
  const citationCandidates = (actions ?? []).filter((node) => node.authorUuid !== profile?.uuid && node.expressionStatus !== 'draft' && node.expressionStatus !== 'pending' && Boolean(node.expressionMarkdown?.trim()) && !allSources.some((source) => source.sourceUuid === node.uuid))
  const effectiveExpression = inheritedExpression
  const actionImages: PostImage[] = (generation?.draft?.images ?? []).flatMap(({ assetUuid, alt }) => {
    const image = images.find((item) => item.assetUuid === assetUuid)
    return image ? [{ ...image, alt }] : []
  })
  const contextValid = !actions || !hasParent || Boolean(continuation)
  // 发布只要求本轮生成了完整草稿；AI 的编辑意见不构成发布门槛。
  const citationsValid = extraSources.every(({ sourceUuid }) => { const choice = citationFor(sourceUuid); return choice.stance === 'adopt' || Boolean(choice.opinion.trim()) })
  const canPublish = local.ready && Boolean(document.trim()) && generated && Boolean(generation?.createAction) && citationsValid && !input.trim() && !sending && !publishing && !uploading && contextValid && !imagePlacementPending
  // 发布按钮只属于“行动”栏目；AI 对话下方只保留状态和切栏提示。
  const viewingAction = local.value.view.tab === 'objective'

  // 来源或引用版本变化时，保留草稿供阅读，但需要重新生成。
  useEffect(() => {
    if (!local.ready) return
    const current = signatureForRef.current(mergedParentUuids)
    if (local.value.contextSignature !== current && (generated || !sourcesChanged)) {
      updateRef.current({ generated: false, sourcesChanged: true })
    }
  }, [actions, extraCitationIds, generated, inheritedExpression, mergedParentUuids, sourcesChanged, local.ready, local.value.contextSignature])

  const publish = async () => {
    if (!canPublish) return
    setPublishing(true); setPublishError('')
    try {
      // 父层确认业务写入成功后才能删除草稿；失败时对话和文档继续保留，允许重试。
      const input = generation?.createAction
      if (input && await onConfirm({ ...input, mergedParentUuids: [...input.mergedParentUuids.filter((uuid) => !extraCitationIds.includes(uuid)), ...extraCitationIds], sourceVersions: allSources.map(({ sourceUuid }) => ({ nodeUuid: sourceUuid, version: actions?.find((node) => node.uuid === sourceUuid)?.version ?? 0 })), citations: extraSources.map(({ sourceUuid }) => ({ sourceUuid, ...citationFor(sourceUuid) })) })) local.remove()
      else setPublishError('节点状态已变化，无法发布行动')
    } catch (error) {
      const message = error instanceof Error ? error.message : '发布失败，请重试'
      setPublishError(message)
    }
    finally { setPublishing(false) }
  }

  const applyGeneration = (result: GenerationView, fallbackInput = '') => {
    update({ generation: result })
    if (result.status !== 'succeeded' || !result.draft || !result.createAction) {
      const message = result.errorCode === 'content_unverified'
        ? '这次整理中有内容无法对应到你的报告。请检查行动、结果和想法后重新整理。'
        : result.errorCode === 'content_invalid' ? 'AI 返回的行动草稿格式不完整，请重新整理。' : 'AI 整理失败，请重新整理。'
      local.update((current) => ({ ...current, generation: result, generated: false, input: fallbackInput, messages: appendWorkspaceNotice(current.messages, message) }))
      return
    }
    const draft = result.draft
    local.update((current) => {
      const messages = [...current.messages, { id: 'ai-' + result.generationUuid, speaker: 'ai' as const, body: draft.reply, model: result.model }]
      return { ...current, generation: result, document: draft.objective, details: { title: draft.title, description: '', points: [], note: '' }, expression: { mode: hasParent ? 'inherit' : 'clear', markdown: '' }, messages,
        generated: true, sourcesChanged: false, imagePlacementPending: images.length > 0, contextSignature: signatureFor(mergedParentUuids) }
    })
  }
  const applyGenerationRef = useRef(applyGeneration)
  applyGenerationRef.current = applyGeneration
  const generateRef = useRef(generate)
  const localUpdateRef = useRef(local.update)
  generateRef.current = generate
  localUpdateRef.current = local.update
  const resumedRequest = useRef<string | undefined>(undefined)
  // 离开行动工作区后服务端继续生成；回来时用同一幂等键恢复结果，不重复计费。
  useEffect(() => {
    if (!local.ready || generated || sending || publishing || !generationRequest || !contextValid) return
    if (generation?.status === 'succeeded' || generation?.status === 'failed' || resumedRequest.current === generationRequest.key) return
    resumedRequest.current = generationRequest.key
    setSending(true)
    void generateRef.current(generationRequest).then((result) => { applyGenerationRef.current(result, generationRequest.input.messages.at(-1) ?? '') }).catch((error) => {
      const business = error instanceof BusinessRequestError && error.kind === 'business'
      const prefix = business && error.code === 10001 ? '' : '暂时无法更新记录：'
      const append = business ? appendWorkspaceNotice : appendWorkspaceError
      localUpdateRef.current((current) => ({ ...current, generationRequest: business ? undefined : current.generationRequest, messages: append(current.messages, prefix + (error instanceof Error ? error.message : '请求失败，请稍后重试。')) }))
    }).finally(() => { setSending(false) })
  }, [contextValid, generated, generation?.status, generationRequest, local.ready, publishing, sending])
  const send = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const clean = input.trim()
    if (!local.ready || !clean || sending || publishing || uploading || !contextValid) return
    const next = [...messages.filter((message) => !message.id.startsWith('error-')), { id: 'user-' + Date.now(), speaker: 'user' as const, body: clean }]
    const requestInput: GenerateInput = { mode: 'action', graphUuid, messages: [clean], conversationUuid: generation?.conversationUuid,
      parentUuid: sourceNodeUuid, mergedParentUuids: extraCitationIds, sourceVersions: allSources.map(({ sourceUuid }) => ({ nodeUuid: sourceUuid, version: actions?.find((node) => node.uuid === sourceUuid)?.version ?? 0 })), citations: extraSources.map(({ sourceUuid }) => ({ sourceUuid, ...citationFor(sourceUuid) })) }
    const request: GenerationRequest = !generated && generationRequest && generation?.status !== 'failed' && JSON.stringify(generationRequest.input) === JSON.stringify(requestInput)
      ? generationRequest : { key: crypto.randomUUID(), input: requestInput }
    update({ messages: next, input: '', generated: false, generationRequest: request })
    setSending(true); setPublishError('')
    try {
      const result = await chat(request, generation?.generationUuid)
      applyGeneration(result.generation, clean)
    } catch (error) {
      const message = error instanceof Error ? error.message : '请求失败，请稍后重试。'
      const business = error instanceof BusinessRequestError && error.kind === 'business'
      const prefix = error instanceof BusinessRequestError && error.kind === 'business' && error.code === 10001 ? '' : '暂时无法更新记录：'
      const append = business ? appendWorkspaceNotice : appendWorkspaceError
      local.update((current) => ({ ...current, generationRequest: business ? undefined : current.generationRequest,
        messages: append(current.messages, prefix + message), input: clean }))
    } finally { setSending(false) }
  }

  const placeImages = async () => {
    if (!local.ready || !generation || generation.status !== 'succeeded' || !generation.createAction || (images.length > 0 && images.some((image) => !image.alt.trim())) || placing || sending || publishing || uploading) return
    setPlacing(true)
    try {
      const result = await placeGenerationImages(generation.generationUuid, images.map((image) => ({ assetUuid: image.assetUuid!, alt: image.alt.trim() })))
      if (result.status !== 'succeeded' || !result.draft) throw new Error('图片放置没有完成，请重试')
      local.update((current) => ({
        ...current, generation: result, document: result.draft!.objective,
        details: { ...current.details, title: result.draft!.title || current.details.title }, imagePlacementPending: false,
        messages: [...current.messages, { id: 'ai-placement-' + Date.now(), speaker: 'ai', body: result.draft!.reply, model: result.model }],
      }))
      setPublishError('')
    } catch (error) {
      const message = error instanceof Error ? error.message : '图片放置失败，请重试'
      local.update((current) => ({ ...current, messages: appendWorkspaceNotice(current.messages, message) }))
    } finally { setPlacing(false) }
  }
  const imageStatus = !images.length && (generation?.draft?.images?.length ?? 0) > 0 ? '图片已移除，待清除正文引用' : !images.length ? '还没有图片' : images.some((image) => !image.alt.trim()) ? '请填写图片备注' : !generation || generation.status !== 'succeeded' ? '先在对话里整理一次行动' : placing ? '正在放置图片…' : imagePlacementPending ? '图片待放置' : '图片已放入正文'

  return (
    <WorkspaceFrame title="记录行动"
      tabs={['conversation', 'objective', 'guide']}
      view={local.value.view} onViewChange={(view) => update({ view })} restoring={!local.ready}
      draftControls={<LocalDraftControls status={local.status} hasDraft={local.hasDraft} disabled={sending || publishing || uploading || !local.ready} onDiscard={() => { local.discard(); setPublishError('') }} />}
      help={<HelpPopover name="action-workspace" context={{hasParent}} />}
      context={hasParent ? { label: sourceNodeNumber !== undefined ? `承接 #${sourceNodeNumber}` : '承接', facts: knownFacts } : undefined}
      starterHint="先说说这次实际做了什么。" messages={messages.filter((message) => message.id !== 'welcome')} profileName={profileName} profile={profile} input={input} placeholder="说说这次实际做了什么"
      sending={sending} sendingLabel={directSources.length ? '正在整理行动和引用态度' : '正在整理行动'} fallbackAIName={generation?.model} disabled={publishing || uploading || !local.ready || !contextValid} onInputChange={(input) => update({ input })} onSend={send} onBack={onBack}
      composerMode={composerMode} onComposerModeChange={setComposerMode} imageModeBadge={images.length}       imageComposer={<div className="grid gap-3">
        <div className="max-h-[min(38vh,320px)] overflow-y-auto overscroll-contain pr-1">
          <DraftImages images={images} ready={local.ready} disabled={sending || publishing || placing} onChange={changeImages} onBusyChange={setUploading} />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
          <span className="text-[11px] leading-4 text-muted">{imageStatus}。图片只用于放置，不会改写正文。</span>
          <button className="primary-button" type="button" onClick={placeImages} disabled={!local.ready || !generation || generation.status !== 'succeeded' || !generation.createAction || (images.length === 0 && !(generation?.draft?.images?.length)) || (images.length > 0 && images.some((image) => !image.alt.trim())) || placing || sending || publishing || uploading}>
            {placing ? '正在放置…' : !images.length ? '清除正文图片' : imagePlacementPending ? '让 AI 放置图片' : '重新放置图片'}
          </button>
        </div>
      </div>}
      action={{ markdown: document, images: actionImages, status: sourcesChanged && document ? '引用背景已更新，文档待重新整理' : undefined, empty: '在 AI 对话中描述这次行动' }}
      expression={{ markdown: effectiveExpression, images: inheritedExpressionImages, status: hasParent ? '沿用承接节点表达' : '暂无表达', empty: '暂无表达' }}
      guide={<DefaultEffectGuide workspace="action" onUse={fillPhrase} />}
      actionControls={<CitationEditor sources={extraSources.map((source) => ({ ...source, removable: true }))} candidates={citationCandidates.map((node) => ({ sourceUuid: node.uuid, nodeNumber: node.number, title: node.expressionTitle ?? '', markdown: node.expressionMarkdown ?? '' }))} choiceFor={citationFor} onChange={changeCitation} onAdd={(uuid) => setExtraCitationIds((current) => current.includes(uuid) ? current : [...current, uuid])} onRemove={(uuid) => setExtraCitationIds((current) => current.filter((id) => id !== uuid))} />}
      footer={viewingAction ? <div className="ml-auto flex items-center gap-3">{publishError && <p className="max-w-[320px] text-[11px] leading-4 text-coral">{publishError} <button className="text-button ml-1 text-[11px]" type="button" onClick={() => window.location.reload()}>刷新页面</button></p>}<button className="primary-button" type="button" onClick={publish} disabled={!canPublish}>{publishing ? '发布中…' : <><Check size={15} />发布行动</>}</button></div> : undefined} />
  )
}

function isSavedMessage(message: ChatMessage): boolean {
  return message.id !== 'welcome' && !message.id.startsWith('error-')
}


function CitationEditor({ sources, candidates, choiceFor, onChange, onAdd, onRemove }: {
  sources: Array<{ sourceUuid: string; nodeNumber: number; title: string; markdown: string; removable?: boolean }>
  candidates: Array<{ sourceUuid: string; nodeNumber: number; title: string; markdown: string }>
  choiceFor: (sourceUuid: string) => { stance: 'adopt' | 'doubt' | 'reject'; opinion: string }
  onChange: (sourceUuid: string, patch: Partial<{ stance: 'adopt' | 'doubt' | 'reject'; opinion: string }>) => void
  onAdd: (sourceUuid: string) => void
  onRemove: (sourceUuid: string) => void
}) {
  return (
    <section className="mb-4 rounded-md border border-line bg-surface px-3 py-3">
      <h3 className="text-xs font-medium">引用表达与观点</h3>
      <p className="mt-1 text-[11px] leading-5 text-muted">引用只用于和其他人的表达建立联系，不会继承对方的表达。</p>
      <div className="mt-2 grid gap-3">
        {sources.length === 0 && <p className="text-xs text-muted">没有引用其他人的表达。</p>}
        {sources.map((source) => {
          const choice = choiceFor(source.sourceUuid)
          return <div key={source.sourceUuid} className="grid gap-2 rounded border border-line bg-paper px-2 py-2">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="min-w-0 truncate">#{source.nodeNumber} · {source.title || source.markdown.slice(0, 24)}</span>
              <div className="flex shrink-0 items-center gap-2">
                <select className="rounded border border-line bg-surface px-2 py-1 text-xs" value={choice.stance} onChange={(event) => onChange(source.sourceUuid, { stance: event.target.value as 'adopt' | 'doubt' | 'reject' })} title="引用态度">
                  <option value="adopt">采纳</option>
                  <option value="doubt">存疑</option>
                  <option value="reject">不采纳</option>
                </select>
                {source.removable && <button className="text-button text-xs" type="button" onClick={() => onRemove(source.sourceUuid)} title="移除引用">移除</button>}
              </div>
            </div>
            <textarea className="min-h-14 rounded border border-line bg-surface px-2 py-1 text-xs leading-5" maxLength={500} value={choice.opinion} placeholder={choice.stance === 'adopt' ? '写一段对这条表达的观点（可选）' : '说明存疑或不采纳的观点'} onChange={(event) => onChange(source.sourceUuid, { opinion: event.target.value })} title="引用观点" />
          </div>
        })}
        {candidates.length > 0 && <label className="flex items-center justify-between gap-3 border-t border-line pt-2 text-xs text-muted">添加引用
          <select className="max-w-[65%] rounded border border-line bg-paper px-2 py-1 text-xs text-ink" value="" onChange={(event) => { if (event.target.value) onAdd(event.target.value) }} title="选择要引用的表达">
            <option value="">选择其他人的表达</option>
            {candidates.map((candidate) => <option key={candidate.sourceUuid} value={candidate.sourceUuid}>#{candidate.nodeNumber} · {(candidate.title || candidate.markdown).slice(0, 28)}</option>)}
          </select>
        </label>}
      </div>
    </section>
  )
}
