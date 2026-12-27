import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Footprints, Lightbulb, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { buildExpressionCitationRefs } from '../../entities/expression/lib/citation-refs'
import type { ExpressionDetailView } from '../../entities/expression/model/types'
import { ExpressionProblemSection } from '../../entities/expression/ui/ExpressionMetaBlocks'
import { GraphContextLink } from '../../entities/graph/ui/GraphContextLink'
import { skillKeys } from '../../entities/skill/api/skills'
import {
  deleteMcpDraft,
  mcpKeys,
  publishMcpDraft,
  readMcpDraft,
  type PublishMcpDraftResult,
} from '../../entities/mcp/api/mcp'
import { formatFullPublicationTime, formatPublicationTime } from '../../shared/lib/date'
import { useCitationJump } from '../../shared/lib/useCitationJump'
import { Dialog } from '../../shared/ui/dialog/Dialog'
import { MarkdownContent } from '../../shared/ui/MarkdownContent'
import { ExpressionTracePanel } from '../expression-detail/ui/ExpressionTraceSection'
import { DraftDetailSkeleton } from './DraftDetailSkeleton'

type McpDraftPreviewProps = {
  userUuid: string
  draftUuid: string
  onBack: () => void
  onPublished: (result: PublishMcpDraftResult) => void
}

/** 1:1 只读 MCP 待发布草稿预览与确认台：不提供手动编辑输入框，只负责发前审阅排版、配图、依据与规则核验并一键确认发布。 */
export function McpDraftPreview({ userUuid, draftUuid, onBack, onPublished }: McpDraftPreviewProps) {
  const client = useQueryClient()
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const { highlightedCode, handleCitationClick } = useCitationJump()

  const query = useQuery({
    queryKey: mcpKeys.draftDetail(draftUuid),
    queryFn: ({ signal }) => readMcpDraft(draftUuid, signal),
    enabled: Boolean(draftUuid),
  })

  const invalidateRelated = (res?: PublishMcpDraftResult) => {
    void client.invalidateQueries({ queryKey: mcpKeys.drafts(userUuid) })
    void client.invalidateQueries({ queryKey: ['profiles'] })
    void client.invalidateQueries({ queryKey: ['personal-actions'] })
    void client.invalidateQueries({ queryKey: skillKeys.all })
    void client.invalidateQueries({ queryKey: ['expressions'] })
    void client.invalidateQueries({ queryKey: ['problems'] })
    void client.invalidateQueries({ queryKey: ['graphs'] })
    if (res?.graphUuid) {
      void client.invalidateQueries({ queryKey: ['expressions', 'graph', res.graphUuid] })
    }
  }

  const publishMutation = useMutation({
    mutationFn: () => publishMcpDraft(draftUuid),
    onSuccess(result) {
      invalidateRelated(result)
      onPublished(result)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteMcpDraft(draftUuid),
    onSuccess() {
      setConfirmDeleteOpen(false)
      void client.invalidateQueries({ queryKey: mcpKeys.drafts(userUuid) })
      onBack()
    },
  })

  if (query.isLoading) {
    return (
      <DraftDetailSkeleton />
    )
  }

  if (query.isError || !query.data) {
    return (
      <div className="w-full pt-6 pb-16">
        <div className="empty-state">
          <p>{query.error instanceof Error ? query.error.message : '草稿不存在或已发布'}</p>
          <button type="button" className="quiet-button" onClick={() => { void query.refetch() }}>重试</button>
        </div>
      </div>
    )
  }

  const draft = query.data
  const isAction = draft.kind === 'action' && Boolean(draft.action)
  const isExpression = draft.kind === 'expression' && Boolean(draft.expression)
  const modeLabel = draft.mode === 'update' ? '编辑' : '新建'
  const draftTitle = (isAction ? draft.action?.title : draft.expression?.title)?.trim() || draft.title

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain list-scroll pt-6 pb-16 max-[800px]:mr-0 max-[800px]:pr-0">
        <article className="w-full">
          {/* ── 对齐全站详情页的标题、元信息与操作区 ── */}
          <header className="grid gap-3.5 border-b border-line/70 pb-5" data-mcp-draft-bar>
            <h2 className="text-2xl font-semibold leading-[1.45] tracking-[-.025em] wrap-break-word text-ink">
              {draftTitle}
            </h2>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs leading-5 text-muted">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-signal/25 bg-signal-soft px-2 py-0.5 text-[11px] font-medium text-signal">
                  {isAction ? <Footprints size={12} /> : <Lightbulb size={12} />}
                  {isAction ? '行动草稿' : '观点草稿'} · {modeLabel}
                </span>
                {isExpression && draft.expression && (
                  <>
                    <span>·</span>
                    <GraphContextLink
                      id={draft.expression.graphUuid}
                      title={draft.expression.graphTitle || draft.expression.graphUuid}
                      onOpen={(gid) => {
                        window.location.hash = 'graph?' + new URLSearchParams({ graphUuid: gid }).toString()
                      }}
                    />
                  </>
                )}
                <span>·</span>
                <span>生成模型：{draft.clientModel}</span>
                <span>·</span>
                <time dateTime={draft.updatedAt} title={formatFullPublicationTime(draft.updatedAt)}>
                  更新于 {formatPublicationTime(draft.updatedAt)}
                </time>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={deleteMutation.isPending || publishMutation.isPending}
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="quiet-button !h-8 !px-3 text-xs text-muted hover:border-coral/40 hover:bg-coral/8 hover:text-coral"
                >
                  <Trash2 size={13} />
                  放弃草稿
                </button>
                <button
                  type="button"
                  disabled={publishMutation.isPending || deleteMutation.isPending}
                  onClick={() => publishMutation.mutate()}
                  className="pill-action-button !h-8 !px-4"
                >
                  <CheckCircle2 size={14} />
                  {publishMutation.isPending ? '发布中…' : '确认发布'}
                </button>
              </div>
            </div>

            <p className="text-xs leading-5 text-muted">
              只读预览：如需调整内容，请在本地 AI 客户端继续对话覆盖更新。
            </p>

            {publishMutation.isError && (
              <p className="text-xs text-coral">
                {publishMutation.error instanceof Error ? publishMutation.error.message : '发布失败，请检查后重试'}
              </p>
            )}
          </header>

          {/* ── 正文区：通栏 1:1 渲染 ── */}
          {isAction && draft.action && (
            <>
              {draft.action.usedSkills && draft.action.usedSkills.length > 0 && (
                <section className="mt-4 flex flex-wrap items-center gap-2" data-draft-skills="true">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
                    <Sparkles size={12} className="text-signal" />
                    发布时将关联并同步 Skill：
                  </span>
                  {draft.action.usedSkills.map((skill) => (
                    <span
                      key={skill.name}
                      title={skill.summary || skill.name}
                      className="inline-flex items-center rounded-full border border-signal/25 bg-signal-soft/75 px-2.5 py-0.5 text-xs font-medium text-signal"
                    >
                      {skill.name}
                    </span>
                  ))}
                </section>
              )}
              <section className="mt-6 text-[15px] leading-[1.85] text-ink">
                <MarkdownContent
                  markdown={draft.action.markdown}
                  privateMedia
                  images={draft.action.images.map((img, i) => ({
                    assetUuid: img.assetUuid,
                    url: img.url,
                    alt: img.altText || `配图 ${i + 1}`,
                  }))}
                />
              </section>
            </>
          )}

          {isExpression && draft.expression && (() => {
            const expr = draft.expression
            const hasTrace = expr.evidenceActions.length > 0 || expr.citations.length > 0
            const traceDetail: ExpressionDetailView = {
              uuid: expr.expressionUuid || draft.uuid,
              graphUuid: expr.graphUuid,
              graphTitle: expr.graphTitle,
              authorUuid: userUuid,
              title: expr.title,
              markdown: expr.markdown,
              model: draft.clientModel,
              evidenceCount: expr.evidenceActions.length,
              citationCount: expr.citations.length,
              version: expr.version ?? 1,
              createdAt: draft.createdAt,
              updatedAt: draft.updatedAt,
              evidenceActions: expr.evidenceActions.map((act) => ({
                uuid: act.uuid,
                title: act.title,
                markdown: act.markdown,
                createdAt: act.createdAt,
              })),
              citations: expr.citations.map((cite) => ({
                uuid: cite.sourceExpressionUuid,
                graphUuid: expr.graphUuid,
                sourceExpressionUuid: cite.sourceExpressionUuid,
                sourceGraphUuid: cite.sourceGraphUuid,
                sourceGraphTitle: cite.sourceGraphTitle,
                sourceTitle: cite.sourceTitle,
                sourceAuthor: cite.sourceAuthorName ? { uuid: '', name: cite.sourceAuthorName, avatar: '' } : undefined,
                targetExpressionUuid: expr.expressionUuid || draft.uuid,
                stance: cite.stance,
                opinion: cite.opinion,
                createdAt: draft.updatedAt,
              })),
              citedBy: [],
              messages: [],
            }
            const draftRefPrefix = `draft-ref-${draft.uuid}`
            const draftCitationRefs = buildExpressionCitationRefs(
              traceDetail.evidenceActions,
              traceDetail.citations,
              draftRefPrefix,
            )
            return (
              <div className="mt-6 grid gap-6">
                <section className="min-w-0 text-[15px] leading-[1.85] text-ink">
                  <MarkdownContent
                    markdown={expr.markdown}
                    privateMedia
                    citationRefs={draftCitationRefs}
                    onCitationClick={handleCitationClick}
                  />
                </section>

                {expr.problem && (
                  <ExpressionProblemSection
                    graphUuid={expr.graphUuid}
                    problemUuid={expr.problem.uuid}
                    title={expr.problem.title}
                    reviewSummary={expr.problem.ruleFeedback}
                  />
                )}

                {hasTrace && (
                  <div className={expr.problem ? '' : 'border-t border-line/70 pt-6'}>
                    <ExpressionTracePanel
                      detail={traceDetail}
                      showIsolatedHint={false}
                      refPrefix={draftRefPrefix}
                      highlightedRefCode={highlightedCode}
                      onOpenExpression={(exprUuid) => {
                        window.location.hash = `graph?${new URLSearchParams({
                          graphUuid: expr.graphUuid,
                          nodeUuid: exprUuid,
                          document: 'expression',
                        }).toString()}`
                      }}
                    />
                  </div>
                )}
              </div>
            )
          })()}
        </article>
      </div>

      {confirmDeleteOpen && (
        <Dialog
          open={confirmDeleteOpen}
          onOpenChange={(open) => { if (!open && !deleteMutation.isPending) setConfirmDeleteOpen(false) }}
          eyebrow="放弃草稿"
          title="确认放弃这条待发布草稿？"
          description="放弃后将从待发布列表中移除，不会影响已经公开发布的内容。"
          className="w-[min(100%-32px,420px)]"
        >
          <p className="mt-3 text-sm leading-6 text-copy">
            放弃后将从待发布列表中移除，不会影响已经公开发布的行动或观点。
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              className="quiet-button"
              disabled={deleteMutation.isPending}
              onClick={() => setConfirmDeleteOpen(false)}
            >
              取消
            </button>
            <button
              type="button"
              className="primary-button bg-coral hover:bg-coral/90"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
            >
              {deleteMutation.isPending ? '删除中…' : '确认放弃'}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  )
}
