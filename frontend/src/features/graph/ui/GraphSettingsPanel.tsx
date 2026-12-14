import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Graph } from '../../../entities/graph/model/types'
import { getPromptDefaults, type PromptDefaults } from '../api/commands'
import { useToast } from '../../../shared/ui/toast/useToast'
import { HelpPopover } from '../../../shared/ui/help/HelpPopover'
import { Switch } from '../../../shared/ui/switch/Switch'
import { validateGraphDescription, validateGraphTitle } from '../../../entities/graph/lib/validation'
import {
  GRAPH_DESCRIPTION_LIMIT,
  GRAPH_DIRECTION_LIMIT,
  GRAPH_PROMPT_FEATURE_ENABLED,
  GRAPH_TITLE_LIMIT,
} from '../../../entities/graph/model/limits'
import {
  canRestoreDefaultGraphPrompt,
  isGraphSettingsDirty,
  normalizeGraphPrompt,
} from '../lib/settings-form'
import { GraphImageField } from './GraphImageField'
import { PromptSettings } from './GraphPromptSettings'

type GraphSettingsPanelProps = {
  id?: string
  graph: Graph
  canEdit?: boolean
  deletionAction?: ReactNode
  onSave: (patch: Pick<Graph, 'title' | 'description' | 'descriptionMarkdown' | 'avatar' | 'backgroundImage' | 'expressionPrompt'>) => void | Promise<void>
}

/** 图设置工作区：编辑基本信息、表达提示词及管理行动图删除状态。 */
export function GraphSettingsPanel({ id, graph, onSave, canEdit = true, deletionAction }: GraphSettingsPanelProps) {
  const { showToast } = useToast()
  const [title, setTitle] = useState(graph.title)
  const [description, setDescription] = useState(graph.description)
  const [descriptionMarkdown, setDescriptionMarkdown] = useState(graph.descriptionMarkdown ?? false)
  const [avatar, setAvatar] = useState(graph.avatar ?? '')
  const [backgroundImage, setBackgroundImage] = useState(graph.backgroundImage ?? '')
  const [promptDraft, setPromptDraft] = useState<string | undefined>(undefined)
  const [imageLoading, setImageLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [promptDefaults, setPromptDefaults] = useState<PromptDefaults>()
  const [promptError, setPromptError] = useState('')

  const expressionPrompt = GRAPH_PROMPT_FEATURE_ENABLED
    ? (promptDraft ?? (graph.expressionPrompt || promptDefaults?.expression || ''))
    : (graph.expressionPrompt ?? '')
  const titleError = validateGraphTitle(title)
  const titleLength = [...title.trim()].length
  const descriptionError = validateGraphDescription(description)
  const descriptionLength = [...description.trim()].length
  const promptOverLimit = GRAPH_PROMPT_FEATURE_ENABLED && [...expressionPrompt].length > GRAPH_DIRECTION_LIMIT
  const isDirty = isGraphSettingsDirty(graph, {
    title,
    description,
    descriptionMarkdown,
    avatar,
    backgroundImage,
    expressionPrompt,
  }, promptDefaults?.expression)
  const canRestoreDefault = canRestoreDefaultGraphPrompt(expressionPrompt, promptDefaults?.expression)

  const isDirtyRef = useRef(isDirty)
  const syncedGraphUuidRef = useRef(graph.uuid)
  useEffect(() => {
    isDirtyRef.current = isDirty
  }, [isDirty])

  useEffect(() => {
    const graphChanged = syncedGraphUuidRef.current !== graph.uuid
    if (!graphChanged && isDirtyRef.current) return
    syncedGraphUuidRef.current = graph.uuid
    setTitle(graph.title)
    setDescription(graph.description)
    setDescriptionMarkdown(graph.descriptionMarkdown ?? false)
    setAvatar(graph.avatar ?? '')
    setBackgroundImage(graph.backgroundImage ?? '')
    setPromptDraft(undefined)
  }, [graph])

  useEffect(() => {
    if (!GRAPH_PROMPT_FEATURE_ENABLED) return
    let cancelled = false
    getPromptDefaults()
      .then((next) => {
        if (!cancelled) setPromptDefaults(next)
      })
      .catch(() => {
        if (!cancelled) setPromptError('暂时无法读取默认提示词')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const reset = () => {
    setTitle(graph.title)
    setDescription(graph.description)
    setDescriptionMarkdown(graph.descriptionMarkdown ?? false)
    setAvatar(graph.avatar ?? '')
    setBackgroundImage(graph.backgroundImage ?? '')
    setPromptDraft(undefined)
  }

  const restoreDefaultPrompt = () => {
    if (!promptDefaults) return
    setPromptDraft(promptDefaults.expression)
  }

  const submit = async () => {
    if (!isDirty || !title.trim() || titleError || descriptionError || promptOverLimit || saving || imageLoading) return
    const nextTitle = title.trim()
    const nextDescription = description.trim()
    const nextAvatar = avatar.trim()
    const nextBackground = backgroundImage.trim()
    const nextPrompt = GRAPH_PROMPT_FEATURE_ENABLED
      ? normalizeGraphPrompt(expressionPrompt, promptDefaults?.expression)
      : (graph.expressionPrompt ?? '').trim()
    setSaving(true)
    try {
      await onSave({
        title: nextTitle,
        description: nextDescription,
        descriptionMarkdown,
        avatar: nextAvatar || undefined,
        backgroundImage: nextBackground || undefined,
        expressionPrompt: nextPrompt,
      })
      setTitle(nextTitle)
      setDescription(nextDescription)
      setAvatar(nextAvatar)
      setBackgroundImage(nextBackground)
      setPromptDraft(undefined)
      showToast({ kind: 'info', message: '引文图设置已保存' })
    } catch (error) {
      showToast({ kind: 'error', message: error instanceof Error ? error.message : '保存失败，请重试' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div id={id} className="grid gap-4 pt-1">
      <section className="rounded-xl border border-line/80 bg-surface p-5 max-[700px]:p-4">
        {canEdit ? (
          <form className="grid gap-5" onSubmit={(event) => { event.preventDefault(); void submit() }}>
            <header className="grid gap-0.5">
              <h3 className="text-sm font-semibold text-ink">基本信息</h3>
              <p className="text-xs text-muted">编辑引文图名称、简介与视觉封面</p>
            </header>

            <fieldset className="contents" disabled={saving || imageLoading}>
              <div className="grid gap-4 rounded-lg border border-line/60 bg-paper/55 p-4">
                <GraphImageField
                  label="引文图头像"
                  value={avatar}
                  fallback={title}
                  kind="avatar"
                  onChange={setAvatar}
                  onLoadingChange={setImageLoading}
                />
                <div className="border-t border-line/60 pt-4">
                  <GraphImageField
                    label="引文图头图"
                    value={backgroundImage}
                    kind="background"
                    onChange={setBackgroundImage}
                    onLoadingChange={setImageLoading}
                  />
                </div>
              </div>

              <div className="grid gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-ink" htmlFor="graph-title">引文图标题</label>
                  <span className={`text-[11px] tabular-nums ${titleError ? 'text-coral' : 'text-muted'}`}>
                    {titleLength}/{GRAPH_TITLE_LIMIT}
                  </span>
                </div>
                <input
                  id="graph-title"
                  className="h-10 rounded-lg border border-line bg-paper px-3 text-[13px] font-normal text-ink outline-none transition-colors focus:border-signal focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--signal)_14%,transparent)]"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
                {titleError && <span className="text-xs text-coral">{titleError}</span>}
              </div>

              <div className="grid gap-1.5">
                <div className="flex items-center gap-1">
                  <label className="text-xs font-semibold text-ink" htmlFor="graph-description">引文图简介</label>
                  <HelpPopover name="graph-description" />
                </div>
                <textarea
                  id="graph-description"
                  className="min-h-24 max-h-72 resize-y overflow-y-auto rounded-lg border border-line bg-paper px-3 py-2.5 text-[13px] font-normal leading-[1.6] text-ink outline-none transition-colors focus:border-signal focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--signal)_14%,transparent)]"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs leading-5">
                  <div className="flex items-center gap-2 text-muted">
                    <Switch id="graph-description-markdown" checked={descriptionMarkdown} onCheckedChange={setDescriptionMarkdown} />
                    <label htmlFor="graph-description-markdown">Markdown格式</label>
                  </div>
                  <span className={`shrink-0 text-[11px] tabular-nums ${descriptionError ? 'text-coral' : 'text-muted'}`}>
                    {descriptionLength}/{GRAPH_DESCRIPTION_LIMIT}
                  </span>
                </div>
                {descriptionError && <span className="text-xs text-coral">{descriptionError}</span>}
              </div>

              {GRAPH_PROMPT_FEATURE_ENABLED && (
                <PromptSettings
                  values={{ expression: expressionPrompt }}
                  onChange={(next) => setPromptDraft(next.expression)}
                  onRestoreDefault={restoreDefaultPrompt}
                  canRestoreDefault={canRestoreDefault}
                  error={promptError}
                />
              )}

              <div className="flex items-center justify-end gap-2 border-t border-line/60 pt-4">
                <button className="quiet-button" type="button" disabled={!isDirty || saving || imageLoading} onClick={reset}>重置</button>
                <button
                  className="primary-button"
                  type="submit"
                  disabled={!isDirty || !title.trim() || Boolean(titleError || descriptionError || promptOverLimit) || saving || imageLoading}
                >
                  {saving ? '保存中…' : '保存'}
                </button>
              </div>
            </fieldset>
          </form>
        ) : (
          <div className="grid gap-4">
            <p className="text-xs leading-5 text-muted">
              {GRAPH_PROMPT_FEATURE_ENABLED
                ? '仅创建者和主要贡献者可修改引文图基本信息与提示词。'
                : '仅创建者可修改引文图基本信息。'}
            </p>
            {GRAPH_PROMPT_FEATURE_ENABLED && (
              <PromptSettings
                values={{ expression: expressionPrompt }}
                onChange={() => {}}
                error={promptError}
                readOnly
                className="border-t border-line pt-4"
              />
            )}
          </div>
        )}
      </section>

      {deletionAction}

      {!GRAPH_PROMPT_FEATURE_ENABLED && (
        <p className="px-1 text-center text-xs leading-5 text-muted" data-graph-management-wip>
          更多管理功能还在开发中
        </p>
      )}
    </div>
  )
}
