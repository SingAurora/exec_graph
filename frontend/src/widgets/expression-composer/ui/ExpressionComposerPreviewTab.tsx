import { BookOpen, CheckCircle2, Lightbulb } from 'lucide-react'
import {
  EXPRESSION_MARKDOWN_LIMIT,
  EXPRESSION_TITLE_LIMIT,
} from '../../../entities/expression/model/limits'
import { GRAPH_PROMPT_FEATURE_ENABLED } from '../../../entities/graph/model/limits'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'

type Props = {
  isRevising?: boolean
  isNewDraft?: boolean
  draftTitle: string
  draftMarkdown: string
  draftModel: string
  draftTitleLength: number
  draftMarkdownLength: number
  problemTitle?: string
  problemRuleSatisfied?: boolean
  problemRuleFeedback?: string
  graphPromptFeedback?: string
}

/** 写观点工作台「观点」Tab：全宽文章样式预览最终将发布的标题与正文，并展示版本态、字数、模型与规则核验说明。 */
export function ExpressionComposerPreviewTab({
  isRevising = false,
  isNewDraft = false,
  draftTitle,
  draftMarkdown,
  draftModel,
  draftTitleLength,
  draftMarkdownLength,
  problemTitle,
  problemRuleSatisfied,
  problemRuleFeedback,
  graphPromptFeedback,
}: Props) {
  const showGraphPromptFeedback = GRAPH_PROMPT_FEATURE_ENABLED && Boolean(graphPromptFeedback)
  const showFeedbackBox = Boolean(problemRuleFeedback || showGraphPromptFeedback)

  return (
    <div className="h-full overflow-y-auto overscroll-contain bg-paper px-6 py-6 thin-scroll" data-composer-preview>
      {draftMarkdown ? (
        <article className="mx-auto grid max-w-[720px] gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-3 text-[11px] tabular-nums text-muted">
            <div className="flex flex-wrap items-center gap-3">
              {isRevising && !isNewDraft ? (
                <span
                  data-preview-draft-state="published"
                  className="inline-flex items-center rounded-full border border-line bg-soft px-2 py-0.5 text-[11px] font-medium text-muted"
                >
                  当前已发布版本
                </span>
              ) : isNewDraft ? (
                <span
                  data-preview-draft-state="draft"
                  className="inline-flex items-center rounded-full border border-signal/30 bg-signal-soft/70 px-2 py-0.5 text-[11px] font-medium text-signal"
                >
                  待发布新草稿
                </span>
              ) : null}
              <span className={draftTitleLength > EXPRESSION_TITLE_LIMIT ? 'font-medium text-coral' : undefined}>
                标题 {draftTitleLength}/{EXPRESSION_TITLE_LIMIT}
              </span>
              <span className={draftMarkdownLength > EXPRESSION_MARKDOWN_LIMIT ? 'font-medium text-coral' : undefined}>
                正文 {draftMarkdownLength}/{EXPRESSION_MARKDOWN_LIMIT}
              </span>
            </div>
            {draftModel && <span>生成模型：{draftModel}</span>}
          </div>

          {showFeedbackBox && (
            <div className="grid gap-2 rounded-xl border border-line/75 bg-surface px-4 py-3 text-xs leading-6">
              {problemRuleFeedback && (
                <div className="flex items-start gap-2">
                  <CheckCircle2
                    size={14}
                    className={`mt-1 shrink-0 ${problemRuleSatisfied ? 'text-adopt' : 'text-coral'}`}
                  />
                  <p className="min-w-0 flex-1 text-copy">
                    <span className="font-medium text-ink">
                      {problemTitle ? `问题「${problemTitle}」规则核验：` : '问题规则核验：'}
                    </span>
                    {problemRuleFeedback}
                  </p>
                </div>
              )}
              {showGraphPromptFeedback && (
                <div className="flex items-start gap-2">
                  <BookOpen size={14} className="mt-1 shrink-0 text-signal" />
                  <p className="min-w-0 flex-1 text-copy">
                    <span className="font-medium text-ink">本图提示词贴合说明：</span>
                    {graphPromptFeedback}
                  </p>
                </div>
              )}
            </div>
          )}

          {draftTitle && (
            <h2 className="text-[22px] font-semibold leading-[1.45] tracking-[-.02em] text-ink">
              {draftTitle}
            </h2>
          )}
          <div className="min-w-0 text-[15px] leading-[1.85] text-ink">
            <MarkdownContent markdown={draftMarkdown} />
          </div>
        </article>
      ) : (
        <div className="grid h-full min-h-[240px] place-items-center text-center">
          <div className="grid max-w-[340px] justify-items-center gap-2">
            <Lightbulb size={22} className="text-muted/70" />
            <p className="text-sm font-medium text-ink">还没有生成观点</p>
            <p className="text-xs leading-6 text-muted">
              在「AI 对话」中聊出你的想法后，最终要发布的标题和正文会生成在这里。
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
