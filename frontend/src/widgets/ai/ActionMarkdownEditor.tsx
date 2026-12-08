import { ArrowLeft, Bold, Check, Code, Columns2, Eye, Heading2, List, Pencil, Quote } from 'lucide-react'
import { useRef, useState, type ReactNode, type SubmitEvent } from 'react'
import type { DraftScope } from '../../entities/draft/api/drafts'
import { ACTION_CONTENT_LIMIT } from '../../entities/action/model/limits'
import { useCloudDraft } from '../../features/draft/model/useCloudDraft'
import { LocalDraftControls } from '../../shared/ui/LocalDraftControls'
import { MarkdownContent } from '../../shared/ui/MarkdownContent'
import {
  applyMarkdownFormat,
  isActionComposerDraft,
  type ActionComposerDraft,
  type ActionEditorView,
  type MarkdownFormatAction,
} from './model/action-markdown'

const formatActions: { action: MarkdownFormatAction; label: string; icon: typeof Heading2 }[] = [
  { action: 'heading', label: '二级标题', icon: Heading2 },
  { action: 'bold', label: '加粗', icon: Bold },
  { action: 'list', label: '无序列表', icon: List },
  { action: 'quote', label: '引用', icon: Quote },
  { action: 'code', label: '代码', icon: Code },
]

const viewOptions: { value: ActionEditorView; label: string; icon: typeof Pencil; splitOnly?: boolean }[] = [
  { value: 'edit', label: '编辑', icon: Pencil },
  { value: 'split', label: '分栏', icon: Columns2, splitOnly: true },
  { value: 'preview', label: '预览', icon: Eye },
]

export type ActionMarkdownEditorProps = {
  title: string
  badge?: string
  contextBar?: ReactNode
  initialMarkdown?: string
  draftScope?: DraftScope
  defaultView?: ActionEditorView
  placeholder: string
  submitLabel: string
  submittingLabel?: string
  requireChange?: boolean
  onBack: () => void
  onSubmit: (markdown: string) => Promise<boolean>
}

/** 行动节点的通用 Markdown 写作台：支持编辑/分栏/预览、轻量格式插入与云端草稿保护，供创建和修改行动复用。 */
export function ActionMarkdownEditor({
  title,
  badge,
  contextBar,
  initialMarkdown = '',
  draftScope,
  defaultView = 'edit',
  placeholder,
  submitLabel,
  submittingLabel = '提交中…',
  requireChange = false,
  onBack,
  onSubmit,
}: ActionMarkdownEditorProps) {
  const [view, setView] = useState<ActionEditorView>(defaultView)
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const draft = useCloudDraft<ActionComposerDraft>({
    scope: draftScope,
    initialValue: { markdown: initialMarkdown },
    validate: isActionComposerDraft,
    hasContent: (value) => value.markdown.trim() !== initialMarkdown.trim(),
  })

  const markdown = draft.value.markdown
  const trimmed = markdown.trim()
  const count = [...trimmed].length
  const changed = trimmed !== initialMarkdown.trim()
  const valid = draft.ready && trimmed.length > 0 && count <= ACTION_CONTENT_LIMIT && (!requireChange || changed)

  const setMarkdown = (next: string) => {
    draft.update({ markdown: next })
  }

  const insertFormat = (action: MarkdownFormatAction) => {
    const element = textareaRef.current
    if (!element || !draft.ready || publishing) return
    const result = applyMarkdownFormat(markdown, element.selectionStart ?? 0, element.selectionEnd ?? 0, action)
    setMarkdown(result.nextValue)
    requestAnimationFrame(() => {
      element.focus()
      element.setSelectionRange(result.selectionStart, result.selectionEnd)
    })
  }

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!valid || publishing) return
    setPublishing(true)
    setError('')
    try {
      const ok = await onSubmit(trimmed)
      if (!ok) {
        setError('节点状态已变化，请刷新后重试')
        return
      }
      await draft.remove()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '提交失败，请重试')
    } finally {
      setPublishing(false)
    }
  }

  return (
    <section className={`mx-auto w-full px-4 pb-12 pt-6 max-[700px]:px-3 ${view === 'split' ? 'max-w-[1080px]' : 'max-w-[860px]'}`}>
      <form className="grid gap-4" onSubmit={submit}>
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <button className="quiet-button" type="button" onClick={onBack}>
              <ArrowLeft size={15} />
              返回
            </button>
            <h1 className="text-lg font-semibold tracking-[-.02em] text-ink">{title}</h1>
            {badge && <span className="rounded-full bg-soft px-2.5 py-0.5 text-xs text-muted">{badge}</span>}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            {draftScope && (
              <LocalDraftControls
                status={draft.status}
                hasDraft={draft.hasDraft}
                disabled={publishing || !draft.ready}
                onDiscard={draft.discard}
              />
            )}
            <button className="primary-button" type="submit" disabled={!valid || publishing}>
              {publishing ? submittingLabel : <><Check size={15} />{submitLabel}</>}
            </button>
          </div>
        </header>

        {contextBar}

        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper/80 px-3 py-2">
            <div className="flex items-center gap-1">
              {formatActions.map(({ action, label, icon: Icon }) => (
                <button
                  key={action}
                  type="button"
                  title={label}
                  disabled={view === 'preview' || !draft.ready || publishing}
                  onClick={() => insertFormat(action)}
                  className="inline-grid size-7 place-items-center rounded border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Icon size={15} />
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center rounded-md border border-line bg-surface p-0.5">
                {viewOptions.map(({ value, label, icon: Icon, splitOnly }) => (
                  <button
                    key={value}
                    type="button"
                    data-active={view === value}
                    onClick={() => setView(value)}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-muted transition hover:text-ink data-[active=true]:bg-signal-soft data-[active=true]:font-medium data-[active=true]:text-signal ${splitOnly ? 'max-[860px]:hidden' : ''}`}
                  >
                    <Icon size={13} />
                    {label}
                  </button>
                ))}
              </div>
              <span className={`text-[11px] tabular-nums ${count > ACTION_CONTENT_LIMIT ? 'text-coral' : 'text-muted'}`}>
                {count}/{ACTION_CONTENT_LIMIT}
              </span>
            </div>
          </div>

          <div className={view === 'split' ? 'grid grid-cols-2 divide-x divide-line max-[860px]:grid-cols-1 max-[860px]:divide-x-0' : ''}>
            {view !== 'preview' && (
              <div className="bg-surface">
                <label className="sr-only" htmlFor="node-action">{title}</label>
                <textarea
                  ref={textareaRef}
                  id="node-action"
                  className="block h-[56dvh] min-h-[420px] max-h-[680px] w-full resize-none overflow-y-auto border-0 bg-transparent px-4 py-3.5 text-sm leading-7 text-ink outline-none"
                  value={markdown}
                  disabled={!draft.ready || publishing}
                  onChange={(event) => setMarkdown(event.target.value)}
                  placeholder={placeholder}
                  maxLength={ACTION_CONTENT_LIMIT}
                />
              </div>
            )}
            {view !== 'edit' && (
              <div className={`h-[56dvh] min-h-[420px] max-h-[680px] overflow-y-auto overscroll-contain bg-paper/60 px-5 py-4 ${view === 'split' ? 'max-[860px]:hidden' : ''}`}>
                {markdown.trim() ? (
                  <MarkdownContent markdown={markdown} />
                ) : (
                  <p className="py-4 text-sm leading-7 text-muted">暂无正文，切换到编辑或分栏开始写作。</p>
                )}
              </div>
            )}
          </div>
        </div>

        {error && <p className="text-sm text-coral">{error}</p>}
      </form>
    </section>
  )
}
