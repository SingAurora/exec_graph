import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatExpressionMarkdownExport } from '../../../entities/expression/lib/format-markdown-export'
import type { ExpressionDetailView } from '../../../entities/expression/model/types'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import { useToast } from '../../../shared/ui/toast/useToast'

type Props = {
  detail: ExpressionDetailView
}

async function writeClipboardText(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(textarea)
  if (!ok) {
    throw new Error('当前浏览器不支持自动复制')
  }
}

/** 观点详情一键复制完整 Markdown 按钮（所有人可见，含正文、行动依据全文、引用观点、AI 对话与来源落款）。 */
export function CopyExpressionMarkdownButton({ detail }: Props) {
  const { showToast } = useToast()
  const [copied, setCopied] = useState(false)
  const resetTimerRef = useRef<number | null>(null)

  useEffect(() => () => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current)
      resetTimerRef.current = null
    }
  }, [])

  const handleCopy = async () => {
    try {
      const markdown = formatExpressionMarkdownExport(detail)
      await writeClipboardText(markdown)
      setCopied(true)
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current)
      }
      resetTimerRef.current = window.setTimeout(() => {
        setCopied(false)
        resetTimerRef.current = null
      }, 1800)
      showToast({ message: '已复制 Markdown' })
    } catch {
      showToast({ message: '复制失败，请检查剪贴板权限', kind: 'error' })
    }
  }

  const label = copied ? '已复制 Markdown' : '复制 Markdown'

  return (
    <Tooltip content={label} side="bottom">
      <button
        type="button"
        title={label}
        data-expression-copy-markdown
        data-copied={copied ? 'true' : 'false'}
        onClick={() => { void handleCopy() }}
        className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${copied ? 'text-adopt hover:bg-soft' : 'text-muted hover:bg-soft hover:text-ink'}`}
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </Tooltip>
  )
}
