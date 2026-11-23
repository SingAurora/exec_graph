import { Heart } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { readExpressionLike, setExpressionLike } from '../../../entities/like/api/likes'
import { useToast } from '../../../shared/ui/toast/useToast'

/** 表达来源节点的点赞入口；点赞不改变表达、行动或约定。 */
export function ExpressionLikeButton({ nodeUuid }: { nodeUuid: string }) {
  const client = useQueryClient()
  const { showToast } = useToast()
  const query = useQuery({ queryKey: ['expression-like', nodeUuid], queryFn: ({ signal }) => readExpressionLike(nodeUuid, signal), enabled: Boolean(nodeUuid) })
  const mutation = useMutation({
    mutationFn: setExpressionLike,
    onSuccess: (result) => client.setQueryData(['expression-like', nodeUuid], result),
    onError: (error) => showToast({ kind: 'error', message: error instanceof Error ? error.message : '点赞失败，请重试' }),
  })
  const liked = query.data?.liked ?? false
  const count = query.data?.count ?? 0
  return (
    <button className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${liked ? 'border-signal/40 bg-signal-soft text-signal' : 'border-line bg-surface text-muted hover:border-signal/50 hover:text-signal'}`}
      type="button" disabled={!nodeUuid || mutation.isPending} title={liked ? '取消点赞' : '点赞表达'} onClick={() => mutation.mutate({ expressionNodeUuid: nodeUuid, liked: !liked })}>
      <Heart size={15} className={liked ? 'fill-current' : ''}/>{count}
    </button>
  )
}
