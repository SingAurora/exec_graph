import { useCallback, useEffect, useRef, useState } from 'react'
import type { InlineCitationRef } from './inline-citations'

/** 处理正文论文式角标点击：平滑滚动到对应行动/引用卡片并短暂高亮，严格清理定时器以兼容 StrictMode。 */
export function useCitationJump() {
  const [highlightedCode, setHighlightedCode] = useState<string | null>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [])

  const handleCitationClick = useCallback((code: string, ref: InlineCitationRef) => {
    if (typeof document !== 'undefined') {
      const target = document.getElementById(ref.targetId)
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    setHighlightedCode(code)
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (typeof window !== 'undefined') {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        setHighlightedCode((current) => (current === code ? null : current))
      }, 1800)
    }
  }, [])

  return { highlightedCode, handleCitationClick }
}
