import {
  Bold,
  Code,
  Columns2,
  Eye,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  Loader2,
  Minus,
  Pencil,
  Quote,
  SquareCode,
  Strikethrough,
  Table,
} from 'lucide-react'
import { Fragment, useRef } from 'react'
import type { ActionEditorView, MarkdownFormatAction } from '../../../entities/personal-action/lib/action-markdown'
import { imageUploadAccept } from '../../../shared/lib/image'

type FormatActionItem = {
  action: MarkdownFormatAction
  label: string
  icon: typeof Heading2
}

const formatActionBeforeImageGroups: FormatActionItem[][] = [
  [
    { action: 'heading', label: '二级标题', icon: Heading2 },
    { action: 'bold', label: '加粗 (Ctrl/⌘+B)', icon: Bold },
    { action: 'italic', label: '斜体 (Ctrl/⌘+I)', icon: Italic },
    { action: 'strikethrough', label: '删除线', icon: Strikethrough },
  ],
  [
    { action: 'list', label: '无序列表', icon: List },
    { action: 'ordered-list', label: '有序列表', icon: ListOrdered },
    { action: 'task-list', label: '任务列表', icon: ListTodo },
    { action: 'quote', label: '引用', icon: Quote },
  ],
]

const codeActionGroup: FormatActionItem[] = [
  { action: 'inline-code', label: '行内代码 (Ctrl/⌘+E)', icon: Code },
  { action: 'code-block', label: '代码块', icon: SquareCode },
  { action: 'link', label: '链接 (Ctrl/⌘+K)', icon: Link2 },
]

const structureTailGroup: FormatActionItem[] = [
  { action: 'table', label: '表格', icon: Table },
  { action: 'divider', label: '分割线', icon: Minus },
]

const compactActionBeforeImageGroups: FormatActionItem[][] = [
  [
    { action: 'heading', label: '二级标题', icon: Heading2 },
    { action: 'bold', label: '加粗 (Ctrl/⌘+B)', icon: Bold },
    { action: 'italic', label: '斜体 (Ctrl/⌘+I)', icon: Italic },
  ],
  [
    { action: 'list', label: '无序列表', icon: List },
    { action: 'ordered-list', label: '有序列表', icon: ListOrdered },
    { action: 'task-list', label: '任务列表', icon: ListTodo },
    { action: 'quote', label: '引用', icon: Quote },
  ],
]

const compactCodeActionGroup: FormatActionItem[] = [
  { action: 'code-block', label: '代码块', icon: SquareCode },
  { action: 'link', label: '链接 (Ctrl/⌘+K)', icon: Link2 },
]

const viewOptions: { value: ActionEditorView; label: string; icon: typeof Pencil; splitOnly?: boolean }[] = [
  { value: 'edit', label: '编辑', icon: Pencil },
  { value: 'split', label: '分栏', icon: Columns2, splitOnly: true },
  { value: 'preview', label: '预览', icon: Eye },
]

type MarkdownEditorToolbarProps = {
  view: ActionEditorView
  onViewChange: (next: ActionEditorView) => void
  allowSplit: boolean
  compactToolbar: boolean
  ready: boolean
  publishing: boolean
  uploading: boolean
  uploadProgress: { current: number; total: number } | null
  referencedImageCount: number
  imageLimit: number
  imageOverLimit: boolean
  count: number
  contentLimit: number
  overLimit: boolean
  onInsertFormat: (action: MarkdownFormatAction) => void
  onUploadFiles: (files: File[]) => void
}

/** Markdown 写作工具栏：排版按钮组、图片选择上传、视图切换与字数/配图计数。 */
export function MarkdownEditorToolbar({
  view,
  onViewChange,
  allowSplit,
  compactToolbar,
  ready,
  publishing,
  uploading,
  uploadProgress,
  referencedImageCount,
  imageLimit,
  imageOverLimit,
  count,
  contentLimit,
  overLimit,
  onInsertFormat,
  onUploadFiles,
}: MarkdownEditorToolbarProps) {
  const imageInputRef = useRef<HTMLInputElement>(null)
  const activeBeforeImageGroups = compactToolbar ? compactActionBeforeImageGroups : formatActionBeforeImageGroups
  const activeCodeGroup = compactToolbar ? compactCodeActionGroup : codeActionGroup
  const activeViewOptions = allowSplit ? viewOptions : viewOptions.filter((option) => !option.splitOnly)

  const renderFormatGroup = (group: FormatActionItem[]) => (
    <>
      {group.map(({ action, label, icon: Icon }) => (
        <button
          key={action}
          type="button"
          title={label}
          disabled={view === 'preview' || !ready || publishing}
          onClick={() => onInsertFormat(action)}
          className="inline-grid size-7 place-items-center rounded border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Icon size={15} />
        </button>
      ))}
    </>
  )

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line bg-paper/70 px-3 py-2">
      <div className="flex flex-wrap items-center gap-0.5">
        {activeBeforeImageGroups.map((group, groupIndex) => (
          <Fragment key={group[0].action}>
            {groupIndex > 0 && <span className="mx-1 h-4 w-px bg-line" />}
            {renderFormatGroup(group)}
          </Fragment>
        ))}
        <span className="mx-1 h-4 w-px bg-line" />
        {renderFormatGroup(activeCodeGroup)}
        <button
          type="button"
          title={uploading ? '正在上传图片…' : `上传图片（支持粘贴截图或拖拽，最多 ${imageLimit} 张）`}
          disabled={view === 'preview' || !ready || publishing || uploading || referencedImageCount >= imageLimit}
          onClick={() => imageInputRef.current?.click()}
          className="inline-grid size-7 place-items-center rounded border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          {uploading ? <Loader2 size={15} className="animate-spin text-signal" /> : <ImagePlus size={15} />}
        </button>
        {!compactToolbar && renderFormatGroup(structureTailGroup)}
        <input
          ref={imageInputRef}
          className="sr-only"
          type="file"
          accept={imageUploadAccept}
          multiple
          title="上传行动图片"
          disabled={!ready || publishing || uploading}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            event.target.value = ''
            if (files.length > 0) onUploadFiles(files)
          }}
        />
      </div>
      <div className="flex items-center gap-3">
        <div className="inline-flex items-center rounded-md border border-line bg-surface p-0.5">
          {activeViewOptions.map(({ value, label, icon: Icon, splitOnly }) => (
            <button
              key={value}
              type="button"
              data-active={view === value}
              onClick={() => onViewChange(value)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-muted transition hover:text-ink data-[active=true]:bg-signal-soft data-[active=true]:font-medium data-[active=true]:text-signal ${splitOnly ? 'max-[860px]:hidden' : ''}`}
            >
              <Icon size={13} />
              {label}
            </button>
          ))}
        </div>
        {(referencedImageCount > 0 || uploading) && (
          <span className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${uploading ? 'font-medium text-signal' : imageOverLimit ? 'font-medium text-coral' : 'text-muted'}`}>
            {uploading ? (
              <>
                <Loader2 size={11} className="animate-spin" />
                {uploadProgress && uploadProgress.total > 1 ? `上传中 ${uploadProgress.current}/${uploadProgress.total}` : '上传中…'}
              </>
            ) : (
              `图 ${referencedImageCount}/${imageLimit}`
            )}
          </span>
        )}
        <span className={`text-[11px] tabular-nums ${overLimit ? 'font-medium text-coral' : 'text-muted'}`}>
          {count}/{contentLimit}
        </span>
      </div>
    </div>
  )
}
