import { BookOpen, Footprints, Lightbulb, Link2, MessageSquareHeart, Search, Sparkles, Target } from 'lucide-react'
import { GRAPH_PROMPT_FEATURE_ENABLED } from '../../../entities/graph/model/limits'

type Props = {
  graphTitle: string
  expressionPrompt?: string
  graphPromptFeedback?: string
}

const DEFAULT_GRAPH_PROMPT = '围绕真实行动依据和所引用的观点展开严谨推演，先厘清前提与边界，再给出清晰可核验的结论；禁止编造未提供的行动事实。'

/** 写观点工作台「观点规范」Tab：集中展示本引文图提示词、AI 内置协作约定与发布前要求。 */
export function ExpressionComposerGuideTab({
  graphTitle,
  expressionPrompt,
  graphPromptFeedback,
}: Props) {
  const trimmedPrompt = expressionPrompt?.trim() || ''

  return (
    <div className="h-full overflow-y-auto overscroll-contain bg-paper px-6 py-6 thin-scroll" data-composer-guide>
      <div className="mx-auto grid max-w-[720px] gap-7">
        {/* 1. 本引文图提示词 */}
        {GRAPH_PROMPT_FEATURE_ENABLED && (
          <section className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                <BookOpen size={15} className="text-signal" />
                本引文图提示词
              </h2>
              <span className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] text-muted">
                可选参考 · 不阻断发布
              </span>
            </div>
            <div className="rounded-xl border border-line/80 bg-surface px-4 py-3.5 text-xs leading-6 text-copy">
              <p className="mb-1.5 text-[11px] font-medium text-muted">
                引文图「{graphTitle}」{trimmedPrompt ? '自定义提示词' : '默认规范'}
              </p>
              <p className="whitespace-pre-wrap break-words">
                {trimmedPrompt || DEFAULT_GRAPH_PROMPT}
              </p>
              {graphPromptFeedback && (
                <div className="mt-3 border-t border-line/60 pt-2.5 text-xs leading-5 text-copy">
                  <span className="font-medium text-signal">本轮 AI 贴合说明：</span>
                  {graphPromptFeedback}
                </div>
              )}
            </div>
          </section>
        )}

        {/* 2. AI 已内置的协作约定 */}
        <section className={GRAPH_PROMPT_FEATURE_ENABLED ? 'grid gap-3 border-t border-line/70 pt-6' : 'grid gap-3'}>
          <div>
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Sparkles size={15} className="text-signal" />
              AI 已经知道这些约定
            </h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              以下规则已内置在系统提示中，你无需重复叮嘱 AI，直接聊出你的真实想法即可。
            </p>
          </div>

          <div className="grid gap-2.5">
            <div className="flex items-start gap-3 rounded-xl border border-line/80 bg-surface px-4 py-3">
              <Link2 size={15} className="mt-0.5 shrink-0 text-signal" />
              <div className="min-w-0 flex-1 text-xs leading-6">
                <p className="font-medium text-ink">引用观点的态度与理由，由 AI 根据对话自动填满（发布必选项）</p>
                <p className="mt-0.5 text-muted">
                  你在「关联」中只需勾选要引用的观点；对话里说明你对他人观点的看法后，AI 会判定「认可 / 质疑 / 反对」并提炼理由回填。所有引用都填满后才可发布（引用本人观点自动锁定为「认可 · 延续本人既有观点」）。
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-line/80 bg-surface px-4 py-3">
              <Target size={15} className="mt-0.5 shrink-0 text-signal" />
              <div className="min-w-0 flex-1 text-xs leading-6">
                <p className="font-medium text-ink">关联问题的规则必须满足（发布必选项）</p>
                <p className="mt-0.5 text-muted">
                  若在「关联」中选择了问题（最多 1 个），AI 会在每轮对话中逐条核验问题规则，说明为什么满足或还差什么。只有规则核验通过，右上角发布按钮才会解锁。
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-line/80 bg-surface px-4 py-3">
              <Footprints size={15} className="mt-0.5 shrink-0 text-signal" />
              <div className="min-w-0 flex-1 text-xs leading-6">
                <p className="font-medium text-ink">严格基于你关联的个人行动，不虚构事实</p>
                <p className="mt-0.5 text-muted">
                  你选中的行动记录会作为客观前提送给 AI，AI 只会围绕真实行动与你的对话来推导，不会编造未做过的实验或数据。
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-line/80 bg-surface px-4 py-3" data-composer-guide-retrieval>
              <Search size={15} className="mt-0.5 shrink-0 text-signal" />
              <div className="min-w-0 flex-1 text-xs leading-6">
                <p className="font-medium text-ink">AI 可按需检索平台资料（只读，经你确认才加入关联）</p>
                <p className="mt-0.5 text-muted">
                  对话中 AI 可按需帮你翻找你本人的个人行动、按单图/跨图或你的 #私有标签 检索并深读观点、了解本图问题与高被引内容，以及查看目标作者公开主页与你们的共同点。所有检索均为只读且严格隔离隐私，找到的新素材只会作为推荐卡片弹出，由你点击确认后才加入关联。
                </p>
              </div>
            </div>

            {GRAPH_PROMPT_FEATURE_ENABLED && (
              <div className="flex items-start gap-3 rounded-xl border border-line/80 bg-surface px-4 py-3">
                <Lightbulb size={15} className="mt-0.5 shrink-0 text-signal" />
                <div className="min-w-0 flex-1 text-xs leading-6">
                  <p className="font-medium text-ink">本图提示词由 AI 说明如何贴合（参考项）</p>
                  <p className="mt-0.5 text-muted">
                    若本图配置了图提示词，AI 也会在生成时回填「为什么满足图提示词」的说明供你核对；图提示词暂不作为强拦截条件。
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 3. 如何和 AI 对话并发布 */}
        <section className="grid gap-3 border-t border-line/70 pt-6">
          <h2 className="text-sm font-semibold text-ink">如何和 AI 对话并发布</h2>
          <ol className="grid gap-2 text-xs leading-6 text-copy">
            <li className="rounded-xl border border-line/70 bg-surface/70 px-4 py-2.5">
              <span className="font-semibold text-ink">1. 先选关联：</span>
              在「关联」中按需挑好要回应的问题（最多 1 个）、个人行动依据和要引用的观点。
            </li>
            <li className="rounded-xl border border-line/70 bg-surface/70 px-4 py-2.5">
              <span className="font-semibold text-ink">2. 在 AI 对话中讨论并要求生成：</span>
              先和 AI 探讨想法、说明你对所引用他人观点的态度和理由；理清思路后主动告诉 AI 帮你生成观点，如选了问题再按反馈完善至规则通过。
            </li>
            <li className="rounded-xl border border-line/70 bg-surface/70 px-4 py-2.5">
              <span className="font-semibold text-ink">3. 核对成品并发布：</span>
              切到「观点」查看最终标题、正文及规则贴合说明，满意后点击右上角发布按钮。
            </li>
          </ol>
        </section>

        {/* 4. 如何借 AI 通过引用建立良好沟通 */}
        <section className="grid gap-3 border-t border-line/70 pt-6" data-composer-guide-communication>
          <div>
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <MessageSquareHeart size={15} className="text-signal" />
              如何借 AI 通过引用建立良好沟通
            </h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              当你准备引用并回应他人观点时，无需记特殊指令，直接在「AI 对话」中像这样开口即可触发沟通建议与素材检索：
            </p>
          </div>

          <div className="grid gap-2 text-xs leading-6">
            <div className="rounded-xl border border-line/80 bg-surface px-4 py-3">
              <p className="font-medium text-ink">找共同点与切入角度</p>
              <p className="mt-0.5 text-muted">「帮我看看我和这位作者有什么共同点，怎么回应更容易聊到一块？」</p>
            </div>
            <div className="rounded-xl border border-line/80 bg-surface px-4 py-3">
              <p className="font-medium text-ink">让质疑或反对更有对话感</p>
              <p className="mt-0.5 text-muted">「我想质疑/反对这篇观点，帮我把理由落回具体事实和个人感受，别让人觉得我在扣帽子或抬杠。」</p>
            </div>
            <div className="rounded-xl border border-line/80 bg-surface px-4 py-3">
              <p className="font-medium text-ink">理顺跨图引用的场景边界</p>
              <p className="mt-0.5 text-muted">「我跨图引用了这篇观点，帮我看看怎么交代两个场景的相似点和边界差异更自然。」</p>
            </div>
            <div className="rounded-xl border border-line/80 bg-surface px-4 py-3">
              <p className="font-medium text-ink">按需翻找行动或私有标签</p>
              <p className="mt-0.5 text-muted">「帮我翻一下我之前记录的某某行动，或搜一下全站我打过 #标签 的观点。」</p>
            </div>
          </div>

          <p className="text-xs leading-5 text-muted">
            说明：AI 仅在你主动提问时提供沟通切入与表达优化建议，不会替你和稀泥或修改你的真实立场，也不会在未获要求时擅自生成正文。
          </p>
        </section>
      </div>
    </div>
  )
}
