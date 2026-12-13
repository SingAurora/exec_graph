import { Lightbulb } from 'lucide-react'
import {
  EXPRESSION_MARKDOWN_LIMIT,
  EXPRESSION_TITLE_LIMIT,
} from '../../../entities/expression/model/limits'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'

type Props = {
  draftTitle: string
  draftMarkdown: string
  draftModel: string
  draftTitleLength: number
  draftMarkdownLength: number
  onOpenChat: () => void
}

/** 写观点工作台「观点」Tab：全宽文章样式预览最终将发布的标题与正文，并展示字数与模型信息。 */
export function ExpressionComposerPreviewTab({
  draftTitle,
  draftMarkdown,
  draftModel,
  draftTitleLength,
  draftMarkdownLength,
  onOpenChat,
}: Props) {
  return (
    <div className="h-full overflow-y-auto overscroll-contain bg-paper px-6 py-6 thin-scroll" data-composer-preview>
      {draftMarkdown ? (
        <article className="mx-auto grid max-w-[720px] gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-3 text-[11px] tabular-nums text-muted">
            <div className="flex items-center gap-3">
              <span className={draftTitleLength > EXPRESSION_TITLE_LIMIT ? 'font-medium text-coral' : undefined}>
                标题 {draftTitleLength}/{EXPRESSION_TITLE_LIMIT}
              </span>
              <span className={draftMarkdownLength > EXPRESSION_MARKDOWN_LIMIT ? 'font-medium text-coral' : undefined}>
                正文 {draftMarkdownLength}/{EXPRESSION_MARKDOWN_LIMIT}
              </span>
            </div>
            {draftModel && <span>生成模型：{draftModel}</span>}
          </div>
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
          <div className="grid max-w-[360px] justify-items-center gap-2.5">
            <Lightbulb size={22} className="text-muted/70" />
            <p className="text-sm font-medium text-ink">尚未生成观点预览</p>
            <p className="text-xs leading-6 text-muted">
              先在「AI 对话」中输入你的核心主张并完成一轮推理，最终生成的标题与正文会呈现于此。
            </p>
            <button
              type="button"
              onClick={onOpenChat}
              className="quiet-button mt-1 text-xs"
            >
              去 AI 对话
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
