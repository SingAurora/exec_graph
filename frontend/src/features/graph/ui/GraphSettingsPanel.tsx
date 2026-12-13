import { ImagePlus, RotateCcw } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import type { Graph } from '../../../entities/graph/model/types'
import { formatMegabytes, imageUploadAccept, imageUploadLimits, readImageFile } from '../../../shared/lib/image'
import { getPromptDefaults, type PromptDefaults } from '../api/commands'
import { GraphAvatar } from '../../../entities/graph/ui/GraphAvatar'
import { defaultGraphBackground } from '../../../entities/graph/lib/appearance'
import { useToast } from '../../../shared/ui/toast/useToast'
import { ImageCropDialog, type ImageCropSource } from '../../../shared/ui/image-crop/ImageCropDialog'
import { HelpPopover } from '../../../shared/ui/help/HelpPopover'
import { Switch } from '../../../shared/ui/switch/Switch'
import { validateGraphDescription, validateGraphTitle } from '../../../entities/graph/lib/validation'
import {
  GRAPH_DESCRIPTION_LIMIT,
  GRAPH_DIRECTION_LIMIT,
  GRAPH_PROMPT_FEATURE_ENABLED,
} from '../../../entities/graph/model/limits'
import {
  canRestoreDefaultGraphPrompt,
  isGraphSettingsDirty,
  normalizeGraphPrompt,
} from '../lib/settings-form'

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
    <section id={id} className="mt-5 rounded-lg border border-line bg-surface px-6 py-5 max-[700px]:px-4">
      {canEdit ? (
        <form className="grid gap-5" onSubmit={(event) => { event.preventDefault(); void submit() }}>
          <h3 className="text-sm font-semibold text-ink">基本信息</h3>
          <fieldset className="contents" disabled={saving || imageLoading}>
            <GraphImageField
              label="引文图头像"
              value={avatar}
              fallback={title}
              kind="avatar"
              onChange={setAvatar}
              onLoadingChange={setImageLoading}
            />
            <GraphImageField
              label="引文图头图"
              value={backgroundImage}
              kind="background"
              onChange={setBackgroundImage}
              onLoadingChange={setImageLoading}
            />
            <div className="grid gap-1.5">
              <label className="text-xs font-semibold text-ink" htmlFor="graph-title">引文图标题</label>
              <input
                id="graph-title"
                className="h-10 rounded-md border border-line bg-paper px-3 text-[13px] font-normal outline-none focus:border-signal focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--signal)_14%,transparent)]"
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
                className="min-h-24 max-h-72 resize-y overflow-y-auto rounded-md border border-line bg-paper px-3 py-2.5 text-[13px] font-normal leading-[1.6] outline-none focus:border-signal focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--signal)_14%,transparent)]"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
              <div className="flex items-center justify-between gap-3 text-xs leading-5">
                <span className="text-coral">{descriptionError}</span>
                <span className={`shrink-0 tabular-nums ${descriptionError ? 'text-coral' : 'text-muted'}`}>{descriptionLength}/{GRAPH_DESCRIPTION_LIMIT}</span>
              </div>
              <div className="flex items-center gap-2 text-xs leading-5 text-muted">
                <Switch id="graph-description-markdown" checked={descriptionMarkdown} onCheckedChange={setDescriptionMarkdown} />
                <label htmlFor="graph-description-markdown">Markdown格式</label>
              </div>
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
            <div className="mt-1 flex justify-end gap-2">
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
      {deletionAction}
    </section>
  )
}

function GraphImageField({ label, value, fallback, kind, onChange, onLoadingChange }: {
  label: string
  value: string
  fallback?: string
  kind: 'avatar' | 'background'
  onChange: (value: string) => void
  onLoadingChange: (loading: boolean) => void
}) {
  const inputId = useId()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [source, setSource] = useState<ImageCropSource>()
  const [cropOpen, setCropOpen] = useState(false)
  const hasCustomImage = Boolean(value.trim())
  const previewImage = value || (kind === 'background' ? defaultGraphBackground : '')

  const selectImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = event.target.files ?? []
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('请选择图片文件')
      return
    }
    const limit = kind === 'avatar' ? imageUploadLimits.avatar : imageUploadLimits.graphCover
    if (file.size > limit) {
      setError(`${kind === 'avatar' ? '引文图头像' : '引文图头图'}不能超过 ${formatMegabytes(limit)}`)
      return
    }
    setLoading(true)
    onLoadingChange(true)
    try {
      setError('')
      setSource({ url: await readImageFile(file), size: file.size })
      setCropOpen(true)
    } catch {
      setError('图片读取失败，请重试')
    } finally {
      setLoading(false)
      onLoadingChange(false)
    }
  }

  return (
    <>
      <div className="grid gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink">{label}</span>
          <button
            className="text-button text-xs"
            type="button"
            disabled={loading || !hasCustomImage}
            onClick={() => {
              setError('')
              onChange('')
            }}
          >
            <RotateCcw size={13} />
            {kind === 'avatar' ? '使用文字头像' : '使用默认头图'}
          </button>
        </div>
        {kind === 'avatar' ? (
          <div className="grid justify-items-start gap-2.5">
            <label
              className="group relative grid size-[72px] flex-none cursor-pointer place-items-center overflow-hidden rounded-[16px] border border-line/80 bg-paper transition hover:border-signal"
              htmlFor={inputId}
              title={loading ? '正在读取图片' : hasCustomImage ? '更换头像' : '上传头像'}
            >
              <GraphAvatar graph={{ title: fallback ?? '', avatar: value }} size="header" />
              <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                <ImagePlus size={18} />
                <span className="sr-only">{hasCustomImage ? '更换头像' : '上传头像'}</span>
              </span>
            </label>
            <label className="quiet-button !h-8 cursor-pointer !px-3 !text-xs" htmlFor={inputId}>
              <ImagePlus size={14} />
              {loading ? '读取中…' : hasCustomImage ? '更换头像' : '上传头像'}
            </label>
          </div>
        ) : (
          <div className="grid gap-2.5">
            <label
              className="group relative block aspect-[5/1] w-full cursor-pointer overflow-hidden rounded-lg border border-line/80 bg-paper transition hover:border-signal"
              htmlFor={inputId}
              title={loading ? '正在读取图片' : hasCustomImage ? '更换头图' : '上传头图'}
            >
              <span className="absolute inset-0 bg-cover bg-center bg-no-repeat" style={{ backgroundImage: `url("${previewImage}")` }} />
              <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                <ImagePlus size={18} />
                <span className="sr-only">{hasCustomImage ? '更换头图' : '上传头图'}</span>
              </span>
            </label>
            <div className="flex items-center">
              <label className="quiet-button !h-8 cursor-pointer !px-3 !text-xs" htmlFor={inputId}>
                <ImagePlus size={14} />
                {loading ? '读取中…' : hasCustomImage ? '更换头图' : '上传头图'}
              </label>
            </div>
          </div>
        )}
        <input id={inputId} className="sr-only" type="file" accept={imageUploadAccept} title={`上传${label}`} disabled={loading} onChange={selectImage} />
        {error && <span className="text-xs text-coral">{error}</span>}
      </div>
      <ImageCropDialog open={cropOpen} image={source} variant={kind === 'avatar' ? 'avatar' : 'graph-cover'} onOpenChange={setCropOpen} onConfirm={onChange} />
    </>
  )
}

function PromptSettings({ values, onChange, onRestoreDefault, canRestoreDefault = false, error, readOnly = false, className = 'mt-2 border-t border-line pt-5' }: {
  values: PromptDefaults
  onChange: (values: PromptDefaults) => void
  onRestoreDefault?: () => void
  canRestoreDefault?: boolean
  error: string
  readOnly?: boolean
  className?: string
}) {
  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <h3 className="text-sm font-semibold text-ink">观点提示词</h3>
          <HelpPopover name="graph-directions" />
        </div>
        {!readOnly && canRestoreDefault && onRestoreDefault && (
          <button className="text-button" type="button" onClick={onRestoreDefault}>
            <RotateCcw size={13} />恢复默认
          </button>
        )}
      </div>
      <div className="mt-3 grid gap-3">
        {error && <p className="rounded-md border border-line bg-paper px-3 py-2 text-[11px] leading-5 text-coral">{error}</p>}
        <DefaultPromptField
          label="提示词内容"
          value={values.expression}
          onChange={readOnly ? undefined : (value) => onChange({ ...values, expression: value })}
        />
        {readOnly && <p className="text-[11px] leading-5 text-muted">引文图提示词当前只读。</p>}
      </div>
    </div>
  )
}

function DefaultPromptField({ label, value, onChange }: { label: string; value: string; onChange?: (value: string) => void }) {
  const length = [...value].length
  const overLimit = length > GRAPH_DIRECTION_LIMIT
  return (
    <label className="grid gap-1.5 text-xs font-semibold text-ink">
      <span className="flex items-center justify-between gap-3">
        {label}
        <span className={`shrink-0 text-[10px] font-normal tabular-nums ${overLimit ? 'text-coral' : 'text-muted'}`}>{length}/{GRAPH_DIRECTION_LIMIT}</span>
      </span>
      <textarea
        className={onChange
          ? 'min-h-40 max-h-72 resize-y overflow-y-auto rounded-md border border-line bg-paper px-3 py-2.5 text-[12px] font-normal leading-[1.7] text-ink outline-none focus:border-signal focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--signal)_14%,transparent)]'
          : 'min-h-40 max-h-72 resize-y overflow-y-auto rounded-md border border-line bg-soft/50 px-3 py-2.5 text-[12px] font-normal leading-[1.7] text-muted outline-none'}
        value={value}
        maxLength={GRAPH_DIRECTION_LIMIT}
        readOnly={!onChange}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
      />
    </label>
  )
}
