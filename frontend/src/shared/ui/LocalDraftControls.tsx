import { LoaderCircle, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Dialog } from './dialog/Dialog'

function formatDraftClock(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

/** 顶栏右上角轻量化云端自动保存标识与清空草稿控制。 */
export function LocalDraftControls({
  status,
  hasDraft,
  savedAt,
  restored = false,
  disabled,
  onDiscard,
  onRetry,
}: {
  status: 'loading' | 'empty' | 'saving' | 'saved' | 'error' | 'conflict'
  hasDraft: boolean
  savedAt?: string | null
  restored?: boolean
  disabled?: boolean
  onDiscard: () => void
  onRetry?: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const clock = formatDraftClock(savedAt)

  const statusText = status === 'loading'
    ? '读取草稿中…'
    : status === 'saving'
      ? '保存草稿中…'
      : status === 'saved'
        ? (restored ? '已恢复上次草稿' : (clock ? `草稿已保存 · ${clock}` : '草稿已保存'))
        : status === 'conflict'
          ? '草稿已在其他页面更新'
          : status === 'error'
            ? '草稿保存失败'
            : ''

  if (!statusText && !hasDraft) return null

  return (
    <div className="flex items-center gap-2.5 text-xs text-muted" data-cloud-draft-status={status}>
      {statusText && (
        <span
          className={`inline-flex items-center gap-1.5 tabular-nums ${
            status === 'error' ? 'text-coral' : status === 'conflict' ? 'text-warning' : 'text-muted'
          }`}
        >
          {status === 'saving' && <LoaderCircle size={12} className="animate-spin text-signal" />}
          {statusText}
        </span>
      )}
      {status === 'error' && onRetry && (
        <button
          type="button"
          className="cursor-pointer border-0 bg-transparent p-0 text-xs font-medium text-signal hover:underline"
          onClick={onRetry}
        >
          重试
        </button>
      )}
      {hasDraft && (
        <button
          className="inline-flex cursor-pointer items-center gap-1 rounded border-0 bg-transparent px-1.5 py-0.5 text-xs text-muted transition hover:bg-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
          type="button"
          title="清空云端草稿"
          disabled={disabled}
          onClick={() => setConfirming(true)}
          data-cloud-draft-clear
        >
          <Trash2 size={12} />
          清空
        </button>
      )}
      <Dialog
        open={confirming}
        onOpenChange={setConfirming}
        eyebrow="清空草稿"
        title="清空这份云端草稿？"
        description="仅清除本次未发布的草稿内容，不会影响已发布的数据。"
        className="w-[min(calc(100%-32px),420px)]"
      >
        <div className="mt-5 flex justify-end gap-2">
          <button className="quiet-button" type="button" onClick={() => setConfirming(false)}>
            继续编辑
          </button>
          <button
            className="primary-button bg-coral hover:bg-coral/90"
            type="button"
            onClick={() => {
              onDiscard()
              setConfirming(false)
            }}
          >
            确认清空
          </button>
        </div>
      </Dialog>
    </div>
  )
}
