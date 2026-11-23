import { useMemo, useState, type FormEvent } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { MessageCircle, Reply, Trash2 } from 'lucide-react'
import { createExpressionComment, deleteExpressionComment, readExpressionComments, type ExpressionComment } from '../../../entities/comment/api/comments'
import { Avatar } from '../../../shared/ui/Avatar'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { useToast } from '../../../shared/ui/toast/useToast'
import { HelpPopover } from '../../../shared/ui/help/HelpPopover'

const COMMENT_LIMIT = 500

/** 表达来源节点下的轻量评论区；评论不进入行动、约定或 AI 上下文。 */
export function ExpressionComments({ nodeUuid }: { nodeUuid: string }) {
  const client = useQueryClient()
  const { showToast } = useToast()
  const [body, setBody] = useState('')
  const [replyTo, setReplyTo] = useState<ExpressionComment>()
  const query = useInfiniteQuery({ queryKey: ['comments', nodeUuid], queryFn: ({ pageParam, signal }) => readExpressionComments(nodeUuid, pageParam, signal), initialPageParam: 1, getNextPageParam: (last) => last.page * last.pageSize < last.total ? last.page + 1 : undefined, enabled: Boolean(nodeUuid) })
  const comments = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data?.pages])
  const total = query.data?.pages[0]?.total ?? 0
  const create = useMutation({
    mutationFn: createExpressionComment,
    onSuccess: () => { setBody(''); setReplyTo(undefined); void client.invalidateQueries({ queryKey: ['comments', nodeUuid] }) },
    onError: (error) => showToast({ kind: 'error', message: error instanceof Error ? error.message : '评论失败，请重试' }),
  })
  const remove = useMutation({
    mutationFn: deleteExpressionComment,
    onSuccess: () => client.invalidateQueries({ queryKey: ['comments', nodeUuid] }),
    onError: (error) => showToast({ kind: 'error', message: error instanceof Error ? error.message : '删除失败，请重试' }),
  })
  const topLevel = comments.filter((comment) => !comment.parentUuid)
  const replies = new Map<string, ExpressionComment[]>()
  for (const comment of comments) if (comment.parentUuid) replies.set(comment.parentUuid, [...(replies.get(comment.parentUuid) ?? []), comment])

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const text = body.trim()
    if (!text || text.length > COMMENT_LIMIT || create.isPending) return
    create.mutate({ expressionNodeUuid: nodeUuid, body: text, parentUuid: replyTo?.uuid })
  }

  return (
    <section className="mt-8 border-t border-line pt-5">
      <div className="flex items-center gap-2"><MessageCircle size={16} className="text-muted"/><h3 className="text-sm font-semibold">评论</h3><span className="text-xs tabular-nums text-muted">{total}</span><HelpPopover name="expression-comments" /></div>
      <form className="mt-3" onSubmit={submit}>
        {replyTo && <div className="mb-2 flex items-center gap-2 text-xs text-muted"><Reply size={13} />回复 {replyTo.author?.name ?? '评论'}<button className="text-button text-xs" type="button" onClick={() => setReplyTo(undefined)}>取消</button></div>}
        <textarea className="min-h-20 w-full resize-y rounded-md border border-line bg-paper px-3 py-2 text-sm leading-6 text-ink outline-none focus:border-signal" maxLength={COMMENT_LIMIT} rows={3} placeholder={replyTo ? '写下回复…' : '写下你的看法…'} value={body} onChange={(event) => setBody(event.target.value)} />
        <div className="mt-2 flex items-center justify-between gap-3"><span className={`text-xs tabular-nums ${body.length >= COMMENT_LIMIT ? 'text-coral' : 'text-muted'}`}>{body.length}/{COMMENT_LIMIT}</span><button className="primary-button" type="submit" disabled={!body.trim() || body.length > COMMENT_LIMIT || create.isPending}>{create.isPending ? '发送中…' : '发送评论'}</button></div>
      </form>
      {query.isLoading ? <p className="py-4 text-sm text-muted">正在读取评论…</p>
        : query.isError ? <p className="py-4 text-sm text-coral">{query.error instanceof Error ? query.error.message : '评论加载失败'}</p>
          : comments.length === 0 ? <p className="py-4 text-sm text-muted">还没有评论，写下第一条吧。</p>
            : <div className="mt-5 grid gap-4">
              {topLevel.map((comment) => <CommentItem key={comment.uuid} comment={comment} replies={replies.get(comment.uuid) ?? []} onReply={setReplyTo} onDelete={(item) => remove.mutate(item.uuid)} deleting={remove.isPending} />)}
            </div>}
      {query.hasNextPage && <button className="quiet-button mt-4" type="button" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>{query.isFetchingNextPage ? '加载中…' : '加载更多评论'}</button>}
    </section>
  )
}

function CommentItem({ comment, replies, onReply, onDelete, deleting }: { comment: ExpressionComment; replies: ExpressionComment[]; onReply: (comment: ExpressionComment) => void; onDelete: (comment: ExpressionComment) => void; deleting: boolean }) {
  return (
    <article>
      <CommentBody comment={comment} onReply={onReply} onDelete={onDelete} deleting={deleting} />
      {replies.length > 0 && <div className="mt-3 grid gap-3 border-l border-line pl-4">{replies.map((reply) => <CommentBody key={reply.uuid} comment={reply} onReply={onReply} onDelete={onDelete} deleting={deleting} />)}</div>}
    </article>
  )
}

function CommentBody({ comment, onReply, onDelete, deleting }: { comment: ExpressionComment; onReply: (comment: ExpressionComment) => void; onDelete: (comment: ExpressionComment) => void; deleting: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <Avatar profile={comment.author} label={comment.author?.name ?? '用'} size="small" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted"><strong className="text-[13px] font-medium text-ink">{comment.author?.name ?? '用户'}</strong><time dateTime={comment.createdAt} title={formatFullPublicationTime(comment.createdAt)}>{formatPublicationTime(comment.createdAt)}</time></div>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-[1.8] text-copy">{comment.body}</p>
        <div className="mt-1 flex items-center gap-3 text-xs text-muted"><button className="inline-flex items-center gap-1 text-button text-xs" type="button" onClick={() => onReply(comment)}><Reply size={13} />回复</button>{comment.canDelete && <button className="inline-flex items-center gap-1 text-button text-xs" type="button" disabled={deleting} onClick={() => onDelete(comment)}><Trash2 size={13} />删除</button>}</div>
      </div>
    </div>
  )
}
