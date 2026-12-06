import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import type { AccountProfile } from '../../../entities/profile/api/profiles'
import { profileHighlightLimit } from '../../../entities/profile/model/highlights'
import { useToast } from '../../../shared/ui/toast/useToast'
import { useAuthStore } from '../../auth/model/auth-store'
import { setProfileHighlights } from '../api/commands'
import { syncProfileHighlightsCache } from '../lib/sync'

function ToggleProfileHighlightAction({ nodeUuid, currentUser }: { nodeUuid: string; currentUser: AccountProfile }) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const ids = [...new Set(currentUser.highlights?.expressionNodeUuids ?? [])]
  const isHighlighted = ids.includes(nodeUuid)

  const mutation = useMutation({
    mutationFn: (nextIds: string[]) => setProfileHighlights(
      { expressionNodeUuids: nextIds, expectedVersion: currentUser.version },
      {},
    ),
    onSuccess(user, nextIds) {
      syncProfileHighlightsCache(queryClient, user)
      showToast({
        kind: 'info',
        message: nextIds.includes(nodeUuid) ? '已加入精选表达' : '已移出精选表达',
      })
    },
    onError(error) {
      showToast({
        kind: 'error',
        message: error instanceof Error ? error.message : '更新精选表达失败',
      })
    },
  })

  const handleClick = () => {
    if (mutation.isPending) return
    if (isHighlighted) {
      mutation.mutate(ids.filter((id) => id !== nodeUuid))
      return
    }
    if (ids.length >= profileHighlightLimit) {
      showToast({
        kind: 'warning',
        message: '最多只能精选 5 条表达，请先在主页移出一条',
      })
      return
    }
    mutation.mutate([...ids, nodeUuid])
  }

  return (
    <button
      type="button"
      className={`quiet-button ${isHighlighted ? 'border-signal/35 bg-signal-soft text-signal' : ''}`}
      data-highlighted={isHighlighted}
      disabled={mutation.isPending}
      onClick={handleClick}
      title={isHighlighted ? '从个人主页精选表达中移出' : '将这条表达加入个人主页精选'}
    >
      <Star size={14} fill={isHighlighted ? 'currentColor' : 'none'} />
      <span>{isHighlighted ? '已在精选' : '设为精选'}</span>
    </button>
  )
}

/** 在表达详情底部提供一键加入或移出主页精选表达的快捷按钮。 */
export function ToggleProfileHighlightButton({ nodeUuid }: { nodeUuid: string }) {
  const currentUser = useAuthStore((state) => state.user)
  if (!currentUser) return null
  return (
    <ToggleProfileHighlightAction nodeUuid={nodeUuid} currentUser={currentUser} />
  )
}
