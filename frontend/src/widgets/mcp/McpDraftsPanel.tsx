import { useQuery } from '@tanstack/react-query'
import { Footprints, Lightbulb, Waypoints } from 'lucide-react'
import { useState } from 'react'
import {
  mcpKeys,
  readMcpDrafts,
  type McpDraftKind,
  type McpDraftSummary,
  type PublishMcpDraftResult,
} from '../../entities/mcp/api/mcp'
import { formatFullPublicationTime, formatPublicationTime } from '../../shared/lib/date'
import { getMarkdownImages } from '../../shared/lib/document-images'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'
import type { PostImage } from '../../shared/model/content'
import { ListEmptyState } from '../../shared/ui/empty-state/EmptyState'
import { ListSkeleton } from '../../shared/ui/ListSkeleton'
import { RecordThumbnails } from '../../shared/ui/RecordThumbnails'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../shared/ui/tabs/Tabs'
import { McpDraftPreview } from './McpDraftPreview'

type McpDraftsPanelProps = {
  userUuid: string
  active?: boolean
  selectedDraftUuid?: string
  onSelectDraft: (draftUuid: string | null) => void
  onPublished: (result: PublishMcpDraftResult) => void
}

/** 独立「草稿」集中管理台：与发现页保持一致的常规 Tab 样式，切换行动与观点草稿列表并进入 1:1 只读预览。 */
export function McpDraftsPanel({ userUuid, active = true, selectedDraftUuid, onSelectDraft, onPublished }: McpDraftsPanelProps) {
  const [kind, setKind] = useState<McpDraftKind>('action')

  const draftsQuery = useQuery({
    queryKey: mcpKeys.drafts(userUuid),
    queryFn: ({ signal }) => readMcpDrafts(signal),
    enabled: active && Boolean(userUuid),
  })

  if (selectedDraftUuid) {
    return (
      <McpDraftPreview
        key={selectedDraftUuid}
        userUuid={userUuid}
        draftUuid={selectedDraftUuid}
        onBack={() => onSelectDraft(null)}
        onPublished={onPublished}
      />
    )
  }

  const allDrafts = draftsQuery.data ?? []
  const actionDrafts = allDrafts.filter((item) => item.kind === 'action')
  const expressionDrafts = allDrafts.filter((item) => item.kind === 'expression')

  const resolveDraftImages = (item: McpDraftSummary): PostImage[] => {
    if (item.kind === 'action') {
      return (item.images ?? []).map((img, idx) => ({
        assetUuid: img.assetUuid,
        url: img.url,
        alt: img.altText || `配图 ${idx + 1}`,
      }))
    }
    if (item.markdown) {
      return getMarkdownImages(item.markdown)
    }
    return []
  }

  const renderList = (items: McpDraftSummary[], currentKind: McpDraftKind) => {
    if (draftsQuery.isLoading) {
      return <ListSkeleton rows={4} />
    }
    if (draftsQuery.isError) {
      return (
        <div className="empty-state">
          <p>{draftsQuery.error instanceof Error ? draftsQuery.error.message : '待发布草稿读取失败'}</p>
          <button type="button" className="quiet-button" onClick={() => { void draftsQuery.refetch() }}>重试</button>
        </div>
      )
    }
    if (items.length === 0) {
      return <ListEmptyState />
    }
    return (
      <div className="min-w-0">
        <section className="divide-y divide-line/60">
          {items.map((item) => {
            const summary = item.markdown ? getMarkdownSummary(item.markdown) : ''
            const images = resolveDraftImages(item)
            const isExpression = currentKind === 'expression'
            return (
              <article key={item.uuid} className="group relative isolate min-w-0 py-5" data-mcp-draft-id={item.uuid}>
                <button
                  type="button"
                  title={isExpression ? '查看观点草稿' : '查看行动草稿'}
                  onClick={() => onSelectDraft(item.uuid)}
                  className="absolute inset-x-0 inset-y-1 z-0 w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal"
                />
                <div className="pointer-events-none relative">
                  {isExpression && item.graphTitle && (
                    <div className="mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs leading-5 text-muted">
                      <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-ink">
                        <Waypoints size={13} className="shrink-0 text-signal" />
                        <span className="truncate font-medium">{item.graphTitle}</span>
                      </span>
                    </div>
                  )}

                  <h3 className="truncate text-base font-semibold leading-6 text-ink transition-colors group-hover:text-signal" title={item.title}>
                    {item.title}
                  </h3>

                  {summary && (
                    <p className="mt-1.5 line-clamp-3 text-sm leading-[1.8] text-copy transition-colors group-hover:text-ink">
                      {summary}
                    </p>
                  )}

                  <RecordThumbnails images={images} privateMedia={!isExpression} />

                  <footer className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs leading-5 text-muted">
                    <span className="rounded bg-soft px-1.5 py-0.5 text-[11px] text-muted">
                      {item.mode === 'update' ? '编辑' : '新建'}
                    </span>
                    <span className="pointer-events-auto relative z-10">{item.clientModel}</span>
                    <time
                      className="pointer-events-auto relative z-10 cursor-text"
                      dateTime={item.updatedAt}
                      title={formatFullPublicationTime(item.updatedAt)}
                    >
                      {formatPublicationTime(item.updatedAt)}
                    </time>
                  </footer>
                </div>
              </article>
            )
          })}
        </section>
      </div>
    )
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:h-auto max-[800px]:overflow-visible">
      <TabsRoot
        value={kind}
        onValueChange={(value) => setKind(value as McpDraftKind)}
        className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible"
      >
        <div className="mt-[23px] shrink-0 bg-paper pb-3">
          <TabsList showDivider={false} compact>
            <TabsTrigger value="action">
              <span className="inline-flex items-center gap-1.5">
                <Footprints size={16} />
                行动
                {actionDrafts.length > 0 && (
                  <span className="text-xs font-normal text-muted tabular-nums">{actionDrafts.length}</span>
                )}
              </span>
            </TabsTrigger>
            <TabsTrigger value="expression">
              <span className="inline-flex items-center gap-1.5">
                <Lightbulb size={16} />
                观点
                {expressionDrafts.length > 0 && (
                  <span className="text-xs font-normal text-muted tabular-nums">{expressionDrafts.length}</span>
                )}
              </span>
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain list-scroll pt-2 pb-12 max-[800px]:mr-0 max-[800px]:pr-0">
          <TabsContent value="action">
            {renderList(actionDrafts, 'action')}
          </TabsContent>
          <TabsContent value="expression">
            {renderList(expressionDrafts, 'expression')}
          </TabsContent>
        </div>
      </TabsRoot>
    </section>
  )
}
