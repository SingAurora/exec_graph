import { ArrowRight, BookOpen, Link2, LoaderCircle, SendHorizontal, Sparkles } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, type FormEvent } from 'react'
import { EXPRESSION_CHAT_MESSAGE_LIMIT } from '../../../entities/expression/model/limits'
import type {
  EvidenceActionView,
  ExpressionMessageView,
  SuggestedCitationView,
} from '../../../entities/expression/model/types'
import { GRAPH_PROMPT_FEATURE_ENABLED } from '../../../entities/graph/model/limits'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import {
  AssistantLiveProgressCard,
  AssistantSuggestedRelationsCard,
  AssistantToolTraceBar,
  type ComposerLiveProgress,
  type ComposerMessageExtra,
} from './ComposerAssistantEnhancements'
import type { SelectedProblemItem } from './ExpressionProblemPickerDialog'

export type ProblemRuleStatus = 'none' | 'pending' | 'failed' | 'passed'

export type ComposerAssistantExtras = {
  graphUuid: string
  byMessageId: Record<string, ComposerMessageExtra>
  liveProgress?: ComposerLiveProgress | null
  selectedActionIds: Set<string>
  selectedCitationIds: Set<string>
  onAdoptAction: (action: EvidenceActionView) => void
  onAdoptCitation: (citation: SuggestedCitationView) => void
}

type Props = {
  selectedProblem: SelectedProblemItem | null
  problemRuleStatus: ProblemRuleStatus
  graphPromptFeedback: string
  messages: ExpressionMessageView[]
  assistantExtras?: ComposerAssistantExtras
  pendingUserMessage?: string
  draftModel?: string
  draftTitle?: string
  draftReady: boolean
  selectedActionCount: number
  selectedCitationCount: number
  chatInput: string
  chatLength: number
  chatOverLimit: boolean
  focusInputSeq?: number
  sending: boolean
  errorText: string
  onChatInputChange: (value: string) => void
  onSend: (event: FormEvent) => void
  onOpenRelations: () => void
  onOpenPreview: () => void
}

/** 写观点工作台「AI 对话」Tab：用户提问靠右柔底气泡、AI 回复全宽无气泡 Markdown，底部固定一体式输入区。 */
export function ExpressionComposerChatTab({
  selectedProblem,
  problemRuleStatus,
  graphPromptFeedback,
  messages,
  assistantExtras,
  pendingUserMessage = '',
  draftModel,
  draftTitle,
  draftReady,
  selectedActionCount,
  selectedCitationCount,
  chatInput,
  chatLength,
  chatOverLimit,
  focusInputSeq = 0,
  sending,
  errorText,
  onChatInputChange,
  onSend,
  onOpenRelations,
  onOpenPreview,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const focusRafRef = useRef<number | null>(null)
  const lastMsgId = messages.at(-1)?.uuid

  const liveStepCount = assistantExtras?.liveProgress?.steps.length ?? 0

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [lastMsgId, pendingUserMessage, sending, liveStepCount])

  useEffect(() => {
    if (focusInputSeq <= 0) return
    focusRafRef.current = requestAnimationFrame(() => {
      focusRafRef.current = null
      textareaRef.current?.focus()
    })
    return () => {
      if (focusRafRef.current !== null) {
        cancelAnimationFrame(focusRafRef.current)
        focusRafRef.current = null
      }
    }
  }, [focusInputSeq])

  const hasAnyRelation = Boolean(selectedProblem) || selectedActionCount > 0 || selectedCitationCount > 0
  const showEmptyState = messages.length === 0 && !pendingUserMessage && !sending
  const inputPlaceholder = messages.length === 0 && !pendingUserMessage
    ? (selectedProblem ? '围绕所选问题说说你的想法…' : '说说你的想法…')
    : (problemRuleStatus === 'failed' ? '按规则反馈补充内容…' : '继续对话调整观点…')

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-paper" data-composer-chat>
      <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-6 py-6 thin-scroll">
        {showEmptyState ? (
          <div className="grid min-h-[180px] flex-1 place-items-center text-center">
            <div className="grid max-w-[360px] justify-items-center gap-2">
              <Sparkles size={22} className="text-muted/70" />
              <p className="text-sm font-medium text-ink">说说你想表达的想法</p>
              <p className="text-xs leading-6 text-muted">
                {hasAnyRelation
                  ? '已选的关联内容会自动带入对话；也可以直接让 AI 帮你翻找行动、搜 #标签 或分析对方共同点，准备好后再让它生成观点。'
                  : '先和 AI 聊聊你的想法，也可以直接让它帮你翻找行动记录、搜 #私有标签 或查看作者共同点；准备好后再让它生成观点。'}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid gap-5">
            {messages.map((msg) => {
              const isUser = msg.speaker === 'user'
              if (isUser) {
                return (
                  <div
                    key={msg.uuid}
                    data-chat-side="right"
                    data-chat-bubble="true"
                    className="flex flex-col items-end gap-1"
                  >
                    <span className="px-1 text-[11px] font-medium text-muted">你</span>
                    <div className="max-w-[80%] rounded-2xl rounded-br-sm border border-signal/20 bg-signal-soft/80 px-3.5 py-2.5 text-[13px] leading-6 text-ink">
                      <MarkdownContent markdown={msg.body} />
                    </div>
                  </div>
                )
              }

              const extra = assistantExtras?.byMessageId[msg.uuid]
              return (
                <div
                  key={msg.uuid}
                  data-chat-side="left"
                  data-chat-bubble="false"
                  className="grid w-full gap-1.5"
                >
                  <div className="flex items-center gap-1.5 text-[11px] text-muted">
                    <Sparkles size={12} className="text-signal" />
                    <span className="font-medium text-copy">AI</span>
                    {draftModel && <span className="opacity-75">· {draftModel}</span>}
                  </div>
                  {extra && extra.toolTraces.length > 0 && (
                    <AssistantToolTraceBar traces={extra.toolTraces} />
                  )}
                  <div className="min-w-0 w-full text-[14px] leading-[1.8] text-ink">
                    <MarkdownContent markdown={msg.body} />
                  </div>
                  {extra && assistantExtras && (extra.suggestedActions.length > 0 || extra.suggestedCitations.length > 0) && (
                    <AssistantSuggestedRelationsCard
                      graphUuid={assistantExtras.graphUuid}
                      actions={extra.suggestedActions}
                      citations={extra.suggestedCitations}
                      selectedActionIds={assistantExtras.selectedActionIds}
                      selectedCitationIds={assistantExtras.selectedCitationIds}
                      onAdoptAction={assistantExtras.onAdoptAction}
                      onAdoptCitation={assistantExtras.onAdoptCitation}
                    />
                  )}
                </div>
              )
            })}

            {pendingUserMessage && (
              <div
                data-chat-side="right"
                data-chat-bubble="true"
                data-chat-pending="true"
                className="flex flex-col items-end gap-1"
              >
                <span className="px-1 text-[11px] font-medium text-muted">你</span>
                <div className="max-w-[80%] rounded-2xl rounded-br-sm border border-signal/20 bg-signal-soft/80 px-3.5 py-2.5 text-[13px] leading-6 text-ink">
                  <MarkdownContent markdown={pendingUserMessage} />
                </div>
              </div>
            )}

            {sending && (
              <AssistantLiveProgressCard progress={assistantExtras?.liveProgress} />
            )}

            {draftReady && !sending && (
              <div className="grid gap-2">
                {GRAPH_PROMPT_FEATURE_ENABLED && graphPromptFeedback && (
                  <div
                    data-graph-prompt-feedback
                    className="flex items-start gap-2 rounded-xl border border-line/75 bg-surface px-4 py-2.5 text-xs leading-5 text-copy"
                  >
                    <BookOpen size={13} className="mt-0.5 shrink-0 text-signal" />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium text-ink">图提示词贴合说明：</span>
                      {graphPromptFeedback}
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-signal/25 bg-signal-soft/45 px-4 py-2.5 text-xs">
                  <span className="min-w-0 truncate text-copy">
                    已生成观点草稿{draftTitle ? `「${draftTitle}」` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenPreview}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 border-0 bg-transparent p-0 font-medium text-signal hover:underline"
                  >
                    查看观点
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 底部一体式输入区 */}
      <div className="shrink-0 border-t border-line bg-surface px-6 pb-4 pt-3">
        <form onSubmit={onSend} className="flex flex-col gap-2">
          <div className="rounded-xl border border-line bg-paper px-3.5 py-2.5 transition-colors focus-within:border-signal">
            <textarea
              ref={textareaRef}
              rows={2}
              value={chatInput}
              disabled={sending}
              onChange={(e) => onChatInputChange(e.target.value)}
              placeholder={inputPlaceholder}
              className="min-h-12 max-h-36 w-full resize-none overflow-y-auto border-0 bg-transparent text-sm leading-6 text-ink outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onOpenRelations}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border-0 bg-transparent px-1.5 py-1 text-xs text-muted transition-colors hover:bg-soft hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              <Link2 size={13} />
              <span className="tabular-nums">
                已关联：问题 {selectedProblem ? 1 : 0} · 行动 {selectedActionCount} · 引用 {selectedCitationCount}
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-2.5">
              <span className={`text-[11px] tabular-nums ${chatOverLimit ? 'font-medium text-coral' : 'text-muted'}`}>
                {chatLength}/{EXPRESSION_CHAT_MESSAGE_LIMIT}
              </span>
              <button
                type="submit"
                title={sending ? 'AI 推理中…' : '发送给 AI'}
                disabled={sending || !chatInput.trim() || chatOverLimit}
                className="inline-grid size-8 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-signal transition hover:bg-soft disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
              >
                {sending ? <LoaderCircle size={16} className="animate-spin text-signal" /> : <SendHorizontal size={17} />}
              </button>
            </div>
          </div>

          {chatOverLimit && (
            <p className="text-xs text-coral">
              单次输入不能超过 {EXPRESSION_CHAT_MESSAGE_LIMIT} 字（当前 {chatLength} 字）
            </p>
          )}
          {errorText && <p className="text-xs text-coral">{errorText}</p>}
        </form>
      </div>
    </div>
  )
}
