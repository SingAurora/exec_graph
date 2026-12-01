import { useState, type RefObject } from 'react'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { Switch } from '../../../shared/ui/switch/Switch'
import type { CreateGraphInput } from '../model/types'
import { validateGraphDescription, validateGraphTitle } from '../../../entities/graph/lib/validation'
import { GRAPH_DESCRIPTION_LIMIT } from '../../../entities/graph/model/limits'

type CreateGraphDialogProps = {
  onClose: () => void
  onCreate: (input: CreateGraphInput) => void | Promise<void>
  returnFocusRef?: RefObject<HTMLElement | null>
}

export function CreateGraphDialog({ onClose, onCreate, returnFocusRef }: CreateGraphDialogProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [descriptionMarkdown, setDescriptionMarkdown] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const titleError = validateGraphTitle(title)
  const descriptionError = validateGraphDescription(description)
  const descriptionLength = [...description.trim()].length

  const submit = async () => {
    const graphTitle = title.trim()
    if (!graphTitle || titleError || descriptionError || saving) return
    setSaving(true); setError('')
    try { await onCreate({ title: graphTitle, description: description.trim(), descriptionMarkdown }) }
    catch (failure) { setError(failure instanceof Error ? failure.message : '创建失败，请重试') }
    finally { setSaving(false) }
  }

  return (
    <Dialog open title="发起行动图" description="创建一个公开的行动图，之后可以随时创建新节点。" className="w-[min(calc(100%-40px),480px)] rounded-lg p-[26px]" returnFocusRef={returnFocusRef} onOpenChange={(open) => { if (!open && !saving) onClose() }}>
      <form className="mt-[23px] grid gap-2" noValidate onSubmit={(event) => { event.preventDefault(); submit() }}>
        <fieldset className="contents" disabled={saving}>
        <div className="mt-2 grid gap-1.5">
          <label className="text-sm font-medium" htmlFor="graph-title">图名称</label>
          <input className="form-input" id="graph-title" required value={title} autoFocus onChange={(event) => setTitle(event.target.value)} placeholder="例如：日常空间整理" />
          {titleError && <span className="text-xs text-coral">{titleError}</span>}
        </div>
        <div className="mt-1 grid gap-1.5">
          <label className="flex items-center justify-between text-sm font-medium" htmlFor="graph-description">图简介<span className="text-xs font-normal text-muted">可选</span></label>
          <textarea className="form-input min-h-28 resize-y leading-6" id="graph-description" value={description} rows={4} onChange={(event) => setDescription(event.target.value)} placeholder="支持 Markdown，介绍这张图" />
          <div className="flex items-center justify-between gap-3 text-xs leading-5">
            <span className="text-coral">{descriptionError}</span>
            <span className={`shrink-0 tabular-nums ${descriptionError ? 'text-coral' : 'text-muted'}`}>{descriptionLength}/{GRAPH_DESCRIPTION_LIMIT}</span>
          </div>
          <div className="flex items-center justify-between gap-3 text-xs leading-5 text-muted"><label htmlFor="graph-create-description-markdown">按 Markdown 渲染简介</label><Switch id="graph-create-description-markdown" checked={descriptionMarkdown} onCheckedChange={setDescriptionMarkdown} /></div>
        </div>
        <div className="mt-[15px] flex justify-end gap-[9px]"><button className="quiet-button" type="button" onClick={onClose}>取消</button><button className="primary-button" type="submit" disabled={!title.trim() || Boolean(titleError || descriptionError)}>发起行动图</button></div>
        </fieldset>
        {error && <p className="text-xs text-coral">{error}</p>}
      </form>
    </Dialog>
  )
}
