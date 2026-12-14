import { Search, Tag, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { TagSummaryView } from '../model/types'
import { filterTagSuggestions, type ParsedExpressionSearch } from '../lib/tag-search'

type Props = {
  rawInput: string
  activeTag: string
  parsed: ParsedExpressionSearch
  tags: TagSummaryView[]
  canUseTags: boolean
  size?: 'default' | 'wide'
  placeholder?: string
  hasOtherScopeTags?: boolean
  onRawInputChange: (next: string) => void
  onSelectTag: (tag: string, remainingKeyword?: string) => void
  onClearTag: () => void
  onClearAll: () => void
  onSubmit?: () => void
  onSwitchToAllGraphs?: () => void
}

/** 通用观点搜索框：支持普通关键词与 `#私有标签` 语法识别、下拉联想及 `[#标签 ×]` 胶囊组合检索。 */
export function ExpressionTagSearchInput({
  rawInput,
  activeTag,
  parsed,
  tags,
  canUseTags,
  size = 'default',
  placeholder,
  hasOtherScopeTags = false,
  onRawInputChange,
  onSelectTag,
  onClearTag,
  onClearAll,
  onSubmit,
  onSwitchToAllGraphs,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [manualDropdownOpen, setManualDropdownOpen] = useState(false)
  const [dismissedTypingInput, setDismissedTypingInput] = useState<string | null>(null)
  const [highlightIndex, setHighlightIndex] = useState(0)

  const typingDropdown = canUseTags && !activeTag && parsed.suggestQuery !== null && dismissedTypingInput !== rawInput
  const dropdownOpen = canUseTags && (typingDropdown || manualDropdownOpen)
  const suggestQuery = typingDropdown ? (parsed.suggestQuery ?? '') : ''
  const suggestions = filterTagSuggestions(tags, suggestQuery)
  const isTagMode = canUseTags && (Boolean(activeTag) || parsed.mode === 'tag-typing' || manualDropdownOpen)

  useEffect(() => {
    setHighlightIndex(0)
  }, [suggestQuery, dropdownOpen, tags.length])

  useEffect(() => {
    if (!dropdownOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setManualDropdownOpen(false)
        if (typingDropdown) setDismissedTypingInput(rawInput)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [dropdownOpen, typingDropdown, rawInput])

  const commitTag = (tag: string) => {
    setManualDropdownOpen(false)
    setDismissedTypingInput(null)
    const remaining = parsed.mode === 'tag-typing' ? parsed.keyword : rawInput.trim()
    onSelectTag(tag, remaining)
    inputRef.current?.focus()
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !rawInput && activeTag) {
      event.preventDefault()
      onClearTag()
      return
    }
    if (event.key === 'Escape' && dropdownOpen) {
      event.preventDefault()
      setManualDropdownOpen(false)
      if (typingDropdown) setDismissedTypingInput(rawInput)
      return
    }
    if (dropdownOpen && suggestions.length > 0) {
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setHighlightIndex((curr) => (curr + 1) % suggestions.length)
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        setHighlightIndex((curr) => (curr - 1 + suggestions.length) % suggestions.length)
        return
      }
      if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
        event.preventDefault()
        const chosen = suggestions[highlightIndex] ?? suggestions[0]
        if (chosen) commitTag(chosen.tag)
        return
      }
    }
    if (event.key === 'Enter' && !event.nativeEvent.isComposing && onSubmit) {
      event.preventDefault()
      setManualDropdownOpen(false)
      onSubmit()
    }
  }

  const handleToggleDropdown = () => {
    if (!canUseTags) return
    if (dropdownOpen) {
      setManualDropdownOpen(false)
      if (typingDropdown) setDismissedTypingInput(rawInput)
      return
    }
    setDismissedTypingInput(null)
    setManualDropdownOpen(true)
    inputRef.current?.focus()
  }

  const boxClass = size === 'wide'
    ? `flex h-10 w-full items-center gap-2 rounded-md border px-3 transition-colors ${isTagMode ? 'border-signal bg-signal-soft/20' : 'border-line bg-surface focus-within:border-signal'}`
    : `flex items-center gap-2 rounded-lg border px-3 py-2 transition-colors ${isTagMode ? 'border-signal bg-signal-soft/20' : 'border-line bg-paper focus-within:border-signal'}`

  const resolvedPlaceholder = activeTag
    ? `在 #${activeTag} 中继续搜标题或正文…`
    : (placeholder ?? (canUseTags ? '搜索观点标题、正文，或输入 # 按私有标签筛选…' : '搜索观点标题或正文'))

  return (
    <div ref={containerRef} className="relative" data-citation-search-box data-tag-mode={isTagMode ? 'true' : 'false'}>
      <div className={boxClass}>
        {isTagMode ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded bg-signal-soft px-1.5 py-0.5 text-[11px] font-medium text-signal" data-tag-mode-badge>
            <Tag size={12} />
            标签
          </span>
        ) : (
          <Search size={15} className="shrink-0 text-muted" />
        )}

        {activeTag && (
          <span
            data-active-tag-chip={activeTag}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-signal/40 bg-signal-soft px-2 py-0.5 text-xs font-medium text-signal"
          >
            <span>#{activeTag}</span>
            <button
              type="button"
              title={`移除标签 #${activeTag}`}
              onClick={() => {
                onClearTag()
                inputRef.current?.focus()
              }}
              className="grid size-3.5 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-signal/80 transition hover:bg-signal/15 hover:text-signal"
            >
              <X size={10} />
            </button>
          </span>
        )}

        <input
          ref={inputRef}
          type="text"
          value={rawInput}
          title={onSubmit ? '搜索观点（按回车搜索，输入 # 可按私有标签筛选）' : '搜索观点'}
          onChange={(e) => {
            const next = e.target.value
            setDismissedTypingInput(null)
            if (next === '' && rawInput !== '' && !activeTag) {
              setManualDropdownOpen(false)
              onClearAll()
              return
            }
            onRawInputChange(next)
            if (manualDropdownOpen && !next.trimStart().startsWith('#')) {
              setManualDropdownOpen(false)
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={resolvedPlaceholder}
          className={`min-w-0 flex-1 border-0 bg-transparent text-ink outline-none ${size === 'wide' ? 'text-[13px] leading-5' : 'text-sm'}`}
        />

        {(rawInput || activeTag) && (
          <button
            type="button"
            title="清空搜索"
            onClick={() => {
              setManualDropdownOpen(false)
              onClearAll()
              inputRef.current?.focus()
            }}
            className="grid size-5 shrink-0 cursor-pointer place-items-center rounded border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink"
          >
            <X size={13} />
          </button>
        )}

        {canUseTags && (
          <button
            type="button"
            title="按私有标签筛选（也可输入 #）"
            data-tag-dropdown-toggle
            data-active={dropdownOpen ? 'true' : 'false'}
            onClick={handleToggleDropdown}
            className={`grid size-6 shrink-0 cursor-pointer place-items-center rounded-md border transition ${dropdownOpen ? 'border-signal/45 bg-signal-soft text-signal' : 'border-line/70 bg-surface text-muted hover:border-signal/40 hover:text-signal'}`}
          >
            <Tag size={13} />
          </button>
        )}
      </div>

      {dropdownOpen && (
        <div
          data-tag-suggestions
          className="absolute top-full right-0 left-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-line bg-surface shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-line/70 px-3 py-1.5 text-[11px] text-muted">
            <span>选择我的私有标签</span>
            <span className="tabular-nums">{suggestions.length} 个</span>
          </div>

          {suggestions.length === 0 ? (
            <div className="grid gap-2 px-3 py-4 text-center text-xs text-muted">
              <p>
                {suggestQuery
                  ? `当前范围没有匹配「#${suggestQuery}」的私有标签`
                  : '当前范围暂无私有标签，可在浏览观点时点击标签按钮添加'}
              </p>
              {hasOtherScopeTags && onSwitchToAllGraphs && (
                <button
                  type="button"
                  onClick={() => {
                    onSwitchToAllGraphs()
                    inputRef.current?.focus()
                  }}
                  className="mx-auto inline-flex cursor-pointer items-center gap-1 rounded-md border border-signal/35 bg-signal-soft/60 px-2.5 py-1 text-xs font-medium text-signal transition hover:bg-signal-soft"
                >
                  切换到「全部引文图」查看全部标签
                </button>
              )}
            </div>
          ) : (
            <div className="max-h-52 overflow-y-auto overscroll-contain p-1.5 thin-scroll">
              {suggestions.map((item, index) => {
                const highlighted = index === highlightIndex
                const selected = item.tag === activeTag
                return (
                  <button
                    key={item.tag}
                    type="button"
                    data-tag-suggestion={item.tag}
                    data-highlighted={highlighted ? 'true' : undefined}
                    onMouseEnter={() => setHighlightIndex(index)}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      commitTag(item.tag)
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-0 px-2.5 py-1.5 text-left text-xs transition ${highlighted || selected ? 'bg-signal-soft/75 font-medium text-signal' : 'bg-transparent text-copy hover:bg-soft'}`}
                  >
                    <span className="truncate">#{item.tag}</span>
                    <span className="shrink-0 tabular-nums text-[11px] text-muted">{item.count} 条</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
