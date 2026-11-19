import { ImagePlus, Trash2 } from 'lucide-react'
import { useEffect, useId, useState, type ChangeEvent, type ReactNode } from 'react'
import type { Graph } from '../../../entities/graph/model/types'
import { formatMegabytes, imageUploadAccept, imageUploadLimits, readImageFile } from '../../../shared/lib/image'
import { getPromptDefaults, type PromptDefaults } from '../api/commands'
import { GraphAvatar } from '../../../entities/graph/ui/GraphAvatar'
import { defaultGraphBackground } from '../../../entities/graph/lib/appearance'
import { useToast } from '../../../shared/ui/toast/useToast'
import { ImageCropDialog, type ImageCropSource } from '../../../shared/ui/image-crop/ImageCropDialog'
import { HelpPopover } from '../../../shared/ui/help/HelpPopover'
import { validateGraphDescription, validateGraphTitle } from '../../../entities/graph/lib/validation'
import { GRAPH_DESCRIPTION_LIMIT } from '../../../entities/graph/model/limits'

type GraphSettingsPanelProps = {
  id?: string
  graph: Graph
  canEdit?: boolean
  deletionAction?: ReactNode
  onSave: (patch: Pick<Graph, 'title' | 'description' | 'avatar' | 'backgroundImage'>) => void | Promise<void>
}

/** Edits the identity of an action graph in the page flow. */
export function GraphSettingsPanel({ id, graph, onSave, canEdit = true, deletionAction }: GraphSettingsPanelProps) {
  const { showToast } = useToast()
  const [title, setTitle] = useState(graph.title)
  const [description, setDescription] = useState(graph.description)
  const [avatar, setAvatar] = useState(graph.avatar ?? '')
  const [backgroundImage, setBackgroundImage] = useState(graph.backgroundImage ?? '')
  const [imageLoading, setImageLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [prompts, setPrompts] = useState<PromptDefaults>()
  const [promptDraft, setPromptDraft] = useState<PromptDefaults>()
  const resetPrompts = () => setPromptDraft(prompts)
  const [promptError, setPromptError] = useState('')
  const titleError = validateGraphTitle(title)
  const descriptionError = validateGraphDescription(description)
  const descriptionLength = [...description.trim()].length

  useEffect(() => {
    setTitle(graph.title)
    setDescription(graph.description)
    setAvatar(graph.avatar ?? '')
    setBackgroundImage(graph.backgroundImage ?? '')
  }, [graph])

  useEffect(() => {
    let cancelled = false
    getPromptDefaults().then((next) => { if (!cancelled) { setPrompts(next); setPromptDraft(next) } }).catch(() => { if (!cancelled) setPromptError('暂时无法读取默认提示词') })
    return () => { cancelled = true }
  }, [])

  const reset = () => {
    setTitle(graph.title)
    setDescription(graph.description)
    setAvatar(graph.avatar ?? '')
    setBackgroundImage(graph.backgroundImage ?? '')
  }

  const submit = async () => {
    if (!title.trim() || titleError || descriptionError || saving || imageLoading) return
    setSaving(true)
    try {
      await onSave({ title: title.trim(), description: description.trim(), avatar: avatar.trim() || undefined, backgroundImage: backgroundImage.trim() || undefined })
    } catch (error) { showToast({ kind: 'error', message: error instanceof Error ? error.message : '保存失败，请重试' }) }
    finally { setSaving(false) }
  }

  return (
    <section id={id} className="mt-5 rounded-lg border border-line bg-surface px-6 py-5 max-[700px]:px-4">
      <div className="border-b border-line pb-4"><h3 className="text-[16px] font-semibold">图设置</h3></div>
      {canEdit && <form className="mt-5 grid gap-3" onSubmit={(event) => { event.preventDefault(); submit() }}>
        <fieldset className="contents" disabled={saving || imageLoading}>
        <GraphImageField label="图头像" value={avatar} fallback={title} kind="avatar" onChange={setAvatar} onLoadingChange={setImageLoading} />
        <GraphImageField label="背景图" value={backgroundImage} kind="background" onChange={setBackgroundImage} onLoadingChange={setImageLoading} />
        <div className="grid gap-1.5">
          <label className="text-xs font-semibold text-ink" htmlFor="graph-title">图标题</label>
          <input id="graph-title" className="h-10 rounded-md border border-line bg-paper px-3 text-[13px] font-normal outline-none focus:border-signal focus:shadow-[0_0_0_3px_rgb(35_107_89_/_0.1)]" value={title} onChange={(event) => setTitle(event.target.value)} />
          {titleError && <span className="text-xs text-coral">{titleError}</span>}
        </div>
        <div className="grid gap-1.5">
          <div className="flex items-center gap-1">
            <label className="text-xs font-semibold text-ink" htmlFor="graph-description">图简介</label>
            <HelpPopover title="图简介">
              <p>支持 Markdown 加粗、列表、表情符号和图片链接。普通链接只显示文字，不能点击。</p>
              <p>最多 {GRAPH_DESCRIPTION_LIMIT} 个字符，包含 Markdown 标记和图片网址；首尾空白不计入。</p>
            </HelpPopover>
          </div>
          <textarea id="graph-description" className="min-h-24 resize-y rounded-md border border-line bg-paper px-3 py-2.5 text-[13px] font-normal leading-[1.6] outline-none focus:border-signal focus:shadow-[0_0_0_3px_rgb(35_107_89_/_0.1)]" value={description} onChange={(event) => setDescription(event.target.value)} />
          <div className="flex items-center justify-between gap-3 text-xs leading-5">
            <span className="text-coral">{descriptionError}</span>
            <span className={`shrink-0 tabular-nums ${descriptionError ? 'text-coral' : 'text-muted'}`}>{descriptionLength}/{GRAPH_DESCRIPTION_LIMIT}</span>
          </div>
        </div>
        <div className="mt-3 flex justify-end gap-2"><button className="quiet-button" type="button" disabled={saving || imageLoading} onClick={reset}>重置</button><button className="primary-button" type="submit" disabled={!title.trim() || Boolean(titleError || descriptionError)}>保存</button></div>
        </fieldset>
      </form>}
      <div className="mt-5 border-t border-line pt-4">
        <div className="border-b border-line pb-4"><h3 className="text-[16px] font-semibold">提示词设置</h3></div>
        <div className="mt-4 grid gap-4">
          <p className="text-[11px] leading-5 text-muted">生成目标和核验规则可编辑；保存能力暂未开放，当前修改不会提交。</p>
          {promptError ? <p className="rounded-md border border-line bg-paper px-3 py-2 text-[11px] leading-5 text-muted">{promptError}</p>
            : prompts && promptDraft ? <>
              <section className="grid gap-3">
                <h4 className="text-[13px] font-semibold text-ink">生成目标</h4>
                <DefaultPromptField label="行动" value={promptDraft.action} onChange={(value) => setPromptDraft((current) => current ? { ...current, action: value } : current)} />
                <DefaultPromptField label="表达" value={promptDraft.expression} onChange={(value) => setPromptDraft((current) => current ? { ...current, expression: value } : current)} />
                <DefaultPromptField label="约定" value={promptDraft.agreement} onChange={(value) => setPromptDraft((current) => current ? { ...current, agreement: value } : current)} />
              </section>
              <details className="rounded-md border border-line bg-paper px-3 py-2">
                <summary className="cursor-pointer text-[13px] font-medium leading-5 text-ink">核验规则</summary>
                <div className="mt-3 grid gap-3">
                  <DefaultPromptField label="行动" value={promptDraft.verificationAction} onChange={(value) => setPromptDraft((current) => current ? { ...current, verificationAction: value } : current)} />
                  <DefaultPromptField label="表达" value={promptDraft.verificationExpression} onChange={(value) => setPromptDraft((current) => current ? { ...current, verificationExpression: value } : current)} />
                  <DefaultPromptField label="约定" value={promptDraft.verificationAgreement} onChange={(value) => setPromptDraft((current) => current ? { ...current, verificationAgreement: value } : current)} />
                </div>
              </details>
              <details className="rounded-md border border-line bg-paper px-3 py-2">
                <summary className="cursor-pointer text-[13px] font-medium leading-5 text-ink">输出契约（只读）</summary>
                <textarea className="mt-2 min-h-28 w-full resize-y rounded-md border border-line bg-soft/50 px-3 py-2 text-[12px] font-normal leading-[1.7] text-muted outline-none" value={promptDraft.contract} disabled />
              </details>
              <div className="flex justify-end gap-2 pt-1">
                <button className="quiet-button" type="button" disabled={!prompts} onClick={resetPrompts}>重置</button>
                <button className="primary-button opacity-50" type="button" disabled>保存</button>
              </div>
            </>
              : <p className="text-[11px] leading-5 text-muted">正在读取默认提示词…</p>}
        </div>
      </div>
      {deletionAction}
    </section>
  )
}

function GraphImageField({ label, value, fallback, kind, onChange, onLoadingChange }: { label: string; value: string; fallback?: string; kind: 'avatar' | 'background'; onChange: (value: string) => void; onLoadingChange: (loading: boolean) => void }) {
  const inputId = useId()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [source, setSource] = useState<ImageCropSource>()
  const [cropOpen, setCropOpen] = useState(false)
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
    if (file.size > limit) { setError(`${kind === 'avatar' ? '图头像' : '背景图'}不能超过 ${formatMegabytes(limit)}`); return }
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
      <div className="grid gap-2">
        <span className="text-xs font-semibold text-ink">{label}</span>
        <div className="flex items-center gap-3">
          <label className={`group relative grid cursor-pointer place-items-center overflow-hidden border border-dashed border-line bg-paper transition hover:border-signal ${kind === 'avatar' ? 'size-16 rounded-[14px]' : 'h-20 min-w-0 flex-1 max-w-[320px] rounded-md'}`} htmlFor={inputId} title={loading ? '正在读取图片' : `编辑${label}`}>
            {kind === 'avatar' ? <GraphAvatar graph={{ title: fallback ?? '', avatar: value }} size="settings" /> : <span className="absolute inset-0 bg-cover bg-center bg-no-repeat" style={{ backgroundImage: `url("${previewImage}")` }} />}
            <span className="absolute inset-0 grid place-items-center bg-black/45 text-[11px] font-semibold text-white opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100"><ImagePlus size={18} /><span className="sr-only">{value ? '更换图片' : '上传图片'}</span></span>
          </label>
          <input id={inputId} className="sr-only" type="file" accept={imageUploadAccept} title={`上传${label}`} disabled={loading} onChange={selectImage} />
          {value && <button className="text-button shrink-0" type="button" onClick={() => { setError(''); onChange('') }}><Trash2 size={14} />{kind === 'avatar' ? '使用文字头像' : '恢复默认'}</button>}
        </div>
        {error && <span className="text-[11px] text-coral">{error}</span>}
      </div>
      <ImageCropDialog open={cropOpen} image={source} variant={kind === 'avatar' ? 'avatar' : 'graph-cover'} onOpenChange={setCropOpen} onConfirm={onChange} />
    </>
  )
}

function DefaultPromptField({ label, value, onChange }: { label: string; value: string; onChange?: (value: string) => void }) {
  return (
    <label className="grid gap-1.5 text-xs font-semibold text-ink">
      <span>{label}</span>
      <textarea
        className={onChange
          ? 'min-h-40 resize-y rounded-md border border-line bg-paper px-3 py-2.5 text-[12px] font-normal leading-[1.7] text-ink outline-none focus:border-signal focus:shadow-[0_0_0_3px_rgb(35_107_89_/_0.1)]'
          : 'min-h-40 resize-y rounded-md border border-line bg-soft/50 px-3 py-2.5 text-[12px] font-normal leading-[1.7] text-muted outline-none'}
        value={value}
        readOnly={!onChange}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
      />
    </label>
  )
}
