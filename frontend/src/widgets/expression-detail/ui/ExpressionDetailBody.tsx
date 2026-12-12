import { ChevronDown, ChevronUp, Footprints, Link2, MessageSquareText, Sparkles, Target, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  deleteExpression,
  expressionKeys,
  readExpressionDetail,
} from '../../../entities/expression/api/expressions'
import type { ExpressionCitationStance, ExpressionDetailView } from '../../../entities/expression/model/types'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { Avatar } from '../../../shared/ui/Avatar'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { useToast } from '../../../shared/ui/toast/useToast'

type Props = {
  expressionUuid: string
  currentUserUuid: string
  showTitle?: boolean
  onAfterDelete?: () => void
  onOpenExpression: (expressionUuid: string) => void
  onOpenProblem?: (problemUuid: string) => void
  onOpenGraph?: (graphUuid: string) => void
  onRevise?: (detail: ExpressionDetailView) => void
  onNavigateAway?: () => void
}

type ExtraTab = 'evidence' | 'citations' | 'conversation' | 'citedBy'

const stanceStyle: Record<ExpressionCitationStance, { label: string; cls: string }> = {
  adopt: { label: '认可', cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  doubt: { label: '质疑', cls: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300' },
  reject: { label: '反对', cls: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300' },
}

/** 表达详情主体：首屏展示最终观点文本，依据行动、引用表达、被引用与 AI 推理对话收纳为次级按需展开区。 */
export function ExpressionDetailBody({
  expressionUuid,
  currentUserUuid,
  showTitle = false,
  onAfterDelete,
  onOpenExpression,
  onOpenProblem,
  onOpenGraph,
  onRevise,
  onNavigateAway,
}: Props) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [expandedTab, setExpandedTab] = useState<ExtraTab | null>(null)

  const detail = useQuery({
    queryKey: expressionKeys.detail(expressionUuid),
    queryFn: ({ signal }) => readExpressionDetail(expressionUuid, signal),
    enabled: Boolean(expressionUuid),
  })

  const deleteMutation = useMutation({
    mutationFn: (uuid: string) => deleteExpression(uuid),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: expressionKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['profiles'] })
      showToast({ message: '观点已删除' })
      onAfterDelete?.()
    },
    onError: (err) => {
      showToast({ message: err instanceof Error ? err.message : '删除失败', kind: 'error' })
    },
  })

  if (detail.isLoading) {
    return (
      <div className="pt-4"><ListSkeleton rows={4} /></div>
    )
  }

  const data = detail.data
  if (detail.isError || !data) {
    return (
      <p className="pt-4 text-sm text-coral">{detail.error instanceof Error ? detail.error.message : '无法加载观点详情'}</p>
    )
  }

  const isAuthor = Boolean(currentUserUuid && data.authorUuid === currentUserUuid)
  const profileHint = data.author ? {
    uuid: data.author.uuid,
    name: data.author.name,
    email: '',
    gender: 'unknown' as const,
    bio: '',
    avatar: data.author.avatar,
    activeDays: 0,
  } : undefined

  const toggleTab = (next: ExtraTab) => {
    setExpandedTab((curr) => (curr === next ? null : next))
  }

  return (
    <div className="grid gap-5">
      {showTitle && (
        <h2 className="text-xl font-semibold leading-[1.45] tracking-[-.02em] wrap-break-word text-ink">
          {data.title || '观点全文'}
        </h2>
      )}

      {/* 元信息栏 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 pb-3 text-xs text-muted">
        <div className="flex flex-wrap items-center gap-3">
          <ProfilePreview profile={profileHint} userUuid={data.authorUuid} className="inline-flex items-center gap-2 text-ink hover:text-signal">
            <Avatar profile={profileHint} label={(data.author?.name ?? data.authorUuid).slice(0, 1)} size="compact" shape="circle" />
            <strong className="text-sm font-medium">{data.author?.name ?? data.authorUuid}</strong>
          </ProfilePreview>
          <time dateTime={data.createdAt} title={formatFullPublicationTime(data.createdAt)}>
            {formatPublicationTime(data.createdAt)}
          </time>
          {onOpenGraph && (
            <GraphContextLink id={data.graphUuid} title={data.graphTitle} onOpen={(gid) => { onNavigateAway?.(); onOpenGraph(gid) }} />
          )}
          {data.model && <span className="rounded bg-soft px-1.5 py-0.5 text-[11px] text-muted">模型：{data.model}</span>}
        </div>
        {isAuthor && (
          <div className="flex items-center gap-2">
            {onRevise && (
              <button
                type="button"
                onClick={() => onRevise(data)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-signal/35 bg-signal-soft px-2.5 py-1 text-xs font-medium text-signal transition hover:bg-signal hover:text-white"
              >
                <Sparkles size={13} />
                继续对话修改
              </button>
            )}
            <button
              type="button"
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (window.confirm('确认删除这条观点？')) deleteMutation.mutate(data.uuid)
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-line px-2 py-1 text-xs text-muted transition hover:border-coral/40 hover:text-coral"
            >
              <Trash2 size={12} />
              删除
            </button>
          </div>
        )}
      </div>

      {data.problem && (
        <div className="-mt-2 flex items-center text-xs">
          {onOpenProblem ? (
            <button
              type="button"
              onClick={() => onOpenProblem(data.problem!.uuid)}
              className="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 font-medium text-signal hover:underline"
            >
              <Target size={13} className="shrink-0" />
              <span>{data.problem.title}</span>
            </button>
          ) : (
            <a
              href={`#graph?${new URLSearchParams({ graphUuid: data.graphUuid, problemUuid: data.problem.uuid }).toString()}`}
              onClick={onNavigateAway}
              className="inline-flex items-center gap-1.5 font-medium text-signal hover:underline"
            >
              <Target size={13} className="shrink-0" />
              <span>{data.problem.title}</span>
            </a>
          )}
        </div>
      )}

      {/* 主体：最终生成的观点文本 */}
      <div className="min-w-0 text-[15px] leading-[1.9] text-ink">
        <MarkdownContent markdown={data.markdown} />
      </div>

      {/* 次级按需展开区：依据行动 / 引用观点 / AI 推理对话 / 被谁引用 */}
      <div className="border-t border-line pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => toggleTab('evidence')}
            data-active={expandedTab === 'evidence'}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${expandedTab === 'evidence' ? 'border-signal/40 bg-signal-soft text-signal' : 'border-line bg-paper text-muted hover:text-ink'}`}
          >
            <Footprints size={13} />
            依据的行动 ({data.evidenceActions.length})
            {expandedTab === 'evidence' ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
          <button
            type="button"
            onClick={() => toggleTab('citations')}
            data-active={expandedTab === 'citations'}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${expandedTab === 'citations' ? 'border-signal/40 bg-signal-soft text-signal' : 'border-line bg-paper text-muted hover:text-ink'}`}
          >
            <Link2 size={13} />
            引用的他人观点 ({data.citations.length})
            {expandedTab === 'citations' ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
          <button
            type="button"
            onClick={() => toggleTab('conversation')}
            data-active={expandedTab === 'conversation'}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${expandedTab === 'conversation' ? 'border-signal/40 bg-signal-soft text-signal' : 'border-line bg-paper text-muted hover:text-ink'}`}
          >
            <MessageSquareText size={13} />
            AI 推理对话 ({data.messages.length})
            {expandedTab === 'conversation' ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
          <button
            type="button"
            onClick={() => toggleTab('citedBy')}
            data-active={expandedTab === 'citedBy'}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${expandedTab === 'citedBy' ? 'border-signal/40 bg-signal-soft text-signal' : 'border-line bg-paper text-muted hover:text-ink'}`}
          >
            <Link2 size={13} />
            被谁引用 ({data.citedBy.length})
            {expandedTab === 'citedBy' ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>

        {expandedTab === 'evidence' && (
          <div className="mt-3 grid gap-2.5">
            {data.evidenceActions.length === 0 ? (
              <p className="rounded-lg bg-soft/60 px-3.5 py-3 text-xs text-muted">暂无可展示的个人行动依据（可能未选用或原行动已删除）。</p>
            ) : (
              data.evidenceActions.map((act) => (
                <div key={act.uuid} className="rounded-lg border border-line/70 bg-paper p-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted">
                    <a
                      href={`#action?actionUuid=${encodeURIComponent(act.uuid)}`}
                      onClick={onNavigateAway}
                      className="text-sm font-medium text-ink transition hover:text-signal"
                    >
                      {act.title || '个人行动记录'}
                    </a>
                    <time dateTime={act.createdAt}>{formatPublicationTime(act.createdAt)}</time>
                  </div>
                  <div className="mt-2 text-xs leading-6 text-copy">
                    <MarkdownContent markdown={act.markdown} />
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {expandedTab === 'citations' && (
          <div className="mt-3 grid gap-2.5">
            {data.citations.length === 0 ? (
              <p className="rounded-lg bg-soft/60 px-3.5 py-3 text-xs text-muted">本条未引用其他人的观点。</p>
            ) : (
              data.citations.map((cite) => {
                const badge = stanceStyle[cite.stance] ?? stanceStyle.adopt
                return (
                  <div key={cite.uuid} className="rounded-lg border border-line/70 bg-paper p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => { setExpandedTab(null); onOpenExpression(cite.sourceExpressionUuid) }}
                        className="cursor-pointer border-0 bg-transparent p-0 text-left text-sm font-medium text-ink hover:text-signal"
                      >
                        {cite.sourceTitle || '查看被引用的观点'}
                      </button>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}>{badge.label}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted">作者：{cite.sourceAuthor?.name || '他人作者'}</p>
                    {cite.opinion && <p className="mt-1.5 text-xs leading-5 text-ink">评语：{cite.opinion}</p>}
                  </div>
                )
              })
            )}
          </div>
        )}

        {expandedTab === 'conversation' && (
          <div className="mt-3 grid gap-2.5">
            {data.messages.length === 0 ? (
              <p className="rounded-lg bg-soft/60 px-3.5 py-3 text-xs text-muted">暂无公开的推理对话记录。</p>
            ) : (
              data.messages.map((msg) => (
                <div
                  key={msg.uuid}
                  className={`rounded-lg border px-3.5 py-2.5 text-xs leading-6 ${msg.speaker === 'user' ? 'border-line bg-paper text-ink' : 'border-signal/25 bg-signal-soft/40 text-ink'}`}
                >
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-muted">
                    <span>{msg.speaker === 'user' ? (data.author?.name ?? '作者') : `固定 AI (${data.model || '推理模型'})`}</span>
                    <time dateTime={msg.createdAt}>{formatPublicationTime(msg.createdAt)}</time>
                  </div>
                  <MarkdownContent markdown={msg.body} />
                </div>
              ))
            )}
          </div>
        )}

        {expandedTab === 'citedBy' && (
          <div className="mt-3 grid gap-2.5">
            {data.citedBy.length === 0 ? (
              <p className="rounded-lg bg-soft/60 px-3.5 py-3 text-xs text-muted">暂未被其他人的观点引用。</p>
            ) : (
              data.citedBy.map((cite) => {
                const badge = stanceStyle[cite.stance] ?? stanceStyle.adopt
                return (
                  <div key={cite.uuid} className="rounded-lg border border-line/70 bg-paper p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => { setExpandedTab(null); onOpenExpression(cite.targetExpressionUuid) }}
                        className="cursor-pointer border-0 bg-transparent p-0 text-left text-sm font-medium text-ink hover:text-signal"
                      >
                        {cite.targetTitle || '查看引用方观点'}
                      </button>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}>{badge.label}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted">引用者：{cite.targetAuthor?.name || '他人作者'}</p>
                    {cite.opinion && <p className="mt-1.5 text-xs leading-5 text-ink">评语：{cite.opinion}</p>}
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>
    </div>
  )
}
