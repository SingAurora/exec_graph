import { BookOpen, Check, Lightbulb, Link2, Sparkles } from 'lucide-react'
import { useState } from 'react'
import type { ExpressionView } from '../../../entities/expression/model/types'
import type { Graph } from '../../../entities/graph/model/types'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { LocalDraftControls } from '../../../shared/ui/LocalDraftControls'
import { BackButton } from '../../../shared/ui/navigation/BackButton'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { useExpressionComposerState } from '../model/useExpressionComposerState'
import { ExpressionActionPickerDialog } from './ExpressionActionPickerDialog'
import { ExpressionCitationPickerDialog } from './ExpressionCitationPickerDialog'
import { ExpressionComposerChatTab } from './ExpressionComposerChatTab'
import { ExpressionComposerGuideTab } from './ExpressionComposerGuideTab'
import { ExpressionComposerPreviewTab } from './ExpressionComposerPreviewTab'
import { ExpressionComposerRelationsTab } from './ExpressionComposerRelationsTab'
import { ExpressionProblemPickerDialog } from './ExpressionProblemPickerDialog'
import { PublishReadinessIndicator } from './PublishReadinessIndicator'

export type ComposerTab = 'chat' | 'relations' | 'preview' | 'guide'

type Props = {
  graph: Graph
  currentUserUuid: string
  expressionUuid?: string
  initialTab?: ComposerTab
  onBack: () => void
  onPublished: (expr: ExpressionView) => void
}

/** 独立整页「写观点 / 修改观点」工作台：全宽单卡片 4 Tab 布局（AI 对话 / 关联 / 观点 / 观点规范）。 */
export function ExpressionComposer({
  graph,
  currentUserUuid,
  expressionUuid,
  initialTab = 'chat',
  onBack,
  onPublished,
}: Props) {
  const [activeTab, setActiveTab] = useState<ComposerTab>(initialTab)
  const [chatFocusSeq, setChatFocusSeq] = useState(0)
  const [problemPickerOpen, setProblemPickerOpen] = useState(false)
  const [actionPickerOpen, setActionPickerOpen] = useState(false)
  const [citationPickerOpen, setCitationPickerOpen] = useState(false)

  const state = useExpressionComposerState({
    graphUuid: graph.uuid,
    currentUserUuid,
    expressionUuid,
    onBack,
    onPublished,
  })

  const handleSelectBlockerTab = (tab: 'chat' | 'relations') => {
    setActiveTab(tab)
    if (tab === 'chat') setChatFocusSeq((seq) => seq + 1)
  }

  if (state.revisingLoading) {
    return (
      <section className="w-full pt-4">
        <ListSkeleton rows={4} />
      </section>
    )
  }

  return (
    <section className="flex h-full min-h-0 w-full flex-col overflow-y-clip max-[1000px]:h-auto max-[1000px]:overflow-visible">
      <header className="flex min-h-[66px] shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line max-[768px]:min-h-[52px] max-[768px]:py-2">
        <div className="relative flex min-w-0 items-center max-[768px]:gap-2">
          <div className="absolute right-full top-1/2 mr-2.5 flex -translate-y-1/2 max-[768px]:static max-[768px]:mr-0 max-[768px]:shrink-0 max-[768px]:translate-y-0">
            <BackButton label="返回引文图" onBack={state.handleRequestBack} />
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink max-[768px]:text-lg">
            {expressionUuid ? '修改观点' : '写观点'}
          </h1>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <LocalDraftControls
            status={state.cloudDraft.status}
            hasDraft={state.hasDraftContent}
            savedAt={state.cloudDraft.savedAt}
            restored={state.cloudDraft.restored}
            disabled={state.sending || state.publishing}
            onDiscard={state.cloudDraft.discard}
            onRetry={state.cloudDraft.retry}
          />
          <button
            type="button"
            disabled={!state.canPublish}
            onClick={state.publish}
            className="primary-button"
          >
            <Check size={15} />
            {state.publishing ? '保存中…' : (expressionUuid ? '确认更新观点' : '发布这条观点')}
          </button>
        </div>
      </header>

      <div className="mt-4 flex min-h-[480px] flex-1 flex-col overflow-hidden rounded-xl border border-line bg-surface">
        <TabsRoot
          value={activeTab}
          onValueChange={(next) => setActiveTab(next as ComposerTab)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-5">
            <TabsList showDivider={false} flush>
              <TabsTrigger value="chat">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles size={15} />
                  AI 对话
                </span>
              </TabsTrigger>
              <TabsTrigger value="relations">
                <span className="inline-flex items-center gap-1.5">
                  <Link2 size={15} />
                  关联
                  {state.relationCount > 0 && (
                    <span className="text-xs font-normal tabular-nums opacity-75">{state.relationCount}</span>
                  )}
                </span>
              </TabsTrigger>
              <TabsTrigger value="preview">
                <span className="inline-flex items-center gap-1.5">
                  <Lightbulb size={15} />
                  观点
                </span>
              </TabsTrigger>
              <TabsTrigger value="guide">
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen size={15} />
                  观点规范
                </span>
              </TabsTrigger>
            </TabsList>

            <PublishReadinessIndicator
              blockers={state.publishBlockers}
              onSelectTab={handleSelectBlockerTab}
            />
          </div>

          <TabsContent value="chat" keepMounted className="flex min-h-0 flex-1 flex-col">
            <ExpressionComposerChatTab
              selectedProblem={state.selectedProblem}
              problemRuleStatus={state.problemRuleStatus}
              graphPromptFeedback={state.graphPromptFeedback}
              messages={state.messages}
              assistantExtras={{
                graphUuid: graph.uuid,
                byMessageId: state.messageExtras,
                liveProgress: state.liveProgress,
                selectedActionIds: new Set(state.selectedActions.map((a) => a.uuid)),
                selectedCitationIds: new Set(state.selectedCitations.map((c) => c.sourceExpressionUuid)),
                onAdoptAction: state.adoptSuggestedAction,
                onAdoptCitation: state.adoptSuggestedCitation,
              }}
              pendingUserMessage={state.pendingUserMessage}
              draftModel={state.draftModel}
              draftTitle={state.draftTitle}
              draftReady={Boolean(state.generationUuid && state.draftMarkdown)}
              selectedActionCount={state.selectedActions.length}
              selectedCitationCount={state.selectedCitations.length}
              chatInput={state.chatInput}
              chatLength={state.chatLength}
              chatOverLimit={state.chatOverLimit}
              focusInputSeq={chatFocusSeq}
              sending={state.sending}
              errorText={state.errorText}
              onChatInputChange={state.setChatInput}
              onSend={state.handleSend}
              onOpenRelations={() => setActiveTab('relations')}
              onOpenPreview={() => setActiveTab('preview')}
            />
          </TabsContent>

          <TabsContent value="relations" keepMounted className="min-h-0 flex-1">
            <ExpressionComposerRelationsTab
              graphUuid={graph.uuid}
              selectedProblem={state.selectedProblem}
              selectedActions={state.selectedActions}
              selectedCitations={state.selectedCitations}
              onOpenProblemPicker={() => setProblemPickerOpen(true)}
              onRemoveProblem={() => state.setSelectedProblem(null)}
              onOpenActionPicker={() => setActionPickerOpen(true)}
              onRemoveAction={state.removeAction}
              onOpenCitationPicker={() => setCitationPickerOpen(true)}
              onRemoveCitation={state.removeCitation}
            />
          </TabsContent>

          <TabsContent value="preview" keepMounted className="min-h-0 flex-1">
            <ExpressionComposerPreviewTab
              isRevising={Boolean(expressionUuid)}
              isNewDraft={Boolean(state.generationUuid)}
              draftTitle={state.draftTitle}
              draftMarkdown={state.draftMarkdown}
              draftModel={state.draftModel}
              draftTitleLength={state.draftTitleLength}
              draftMarkdownLength={state.draftMarkdownLength}
              problemTitle={state.selectedProblem?.title}
              problemRuleSatisfied={state.problemRuleStatus === 'passed'}
              problemRuleFeedback={state.problemRuleStatus === 'passed' || state.problemRuleStatus === 'failed' ? state.problemRuleFeedback : ''}
              graphPromptFeedback={state.graphPromptFeedback}
            />
          </TabsContent>

          <TabsContent value="guide" keepMounted className="min-h-0 flex-1">
            <ExpressionComposerGuideTab
              graphTitle={graph.title}
              expressionPrompt={graph.expressionPrompt}
              graphPromptFeedback={state.graphPromptFeedback}
            />
          </TabsContent>
        </TabsRoot>
      </div>

      <ExpressionProblemPickerDialog
        open={problemPickerOpen}
        graphUuid={graph.uuid}
        selectedProblem={state.selectedProblem}
        onOpenChange={setProblemPickerOpen}
        onConfirm={state.setSelectedProblem}
      />

      <ExpressionActionPickerDialog
        open={actionPickerOpen}
        currentUserUuid={currentUserUuid}
        selectedActions={state.selectedActions}
        onOpenChange={setActionPickerOpen}
        onConfirm={state.setSelectedActions}
      />

      <ExpressionCitationPickerDialog
        open={citationPickerOpen}
        graphUuid={graph.uuid}
        currentUserUuid={currentUserUuid}
        excludeExpressionUuid={state.revising?.uuid}
        selectedCitations={state.selectedCitations}
        onOpenChange={setCitationPickerOpen}
        onConfirm={state.setSelectedCitations}
      />

      <Dialog
        open={state.confirmLeaveOpen}
        onOpenChange={state.setConfirmLeaveOpen}
        eyebrow={expressionUuid ? '放弃修改' : '离开写观点'}
        title="当前内容尚未发布，确定离开吗？"
        description="离开后当前未发布的草稿、对话进度与刚调整的关联将不会被保留。"
        className="w-[min(calc(100%-32px),420px)]"
      >
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            className="quiet-button"
            onClick={() => state.setConfirmLeaveOpen(false)}
          >
            继续编辑
          </button>
          <button
            type="button"
            className="primary-button bg-coral hover:bg-coral/90"
            onClick={() => {
              state.setConfirmLeaveOpen(false)
              onBack()
            }}
          >
            确认离开
          </button>
        </div>
      </Dialog>
    </section>
  )
}
