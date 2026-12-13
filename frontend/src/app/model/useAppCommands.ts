import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { actionKeys, type VersionedAction } from '../../entities/action/api/context'
import { useAuthStore } from '../../features/auth/model/auth-store'
import { followingKeys, followingTabKeys } from '../../entities/following/api/following'
import { profileTabKeys } from '../../entities/profile/api/profiles'
import { createGraph, removeGraph, updateGraph } from '../../features/graph/api/commands'
import { setFollowing } from '../../features/follow/api/commands'
import { updateProfile } from '../../features/profile/api/commands'

// 同一内容的失败重试复用幂等键，避免服务已写入、响应却丢失时创建两份记录。
function submissionKey(current: { fingerprint: string; key: string } | undefined, input: unknown) {
  const fingerprint = JSON.stringify(input)
  return current?.fingerprint === fingerprint ? current : { fingerprint, key: crypto.randomUUID() }
}

/** 集中装配全局 mutation（写入操作）；只把服务已确认的数据更新到 Query 缓存。 */
export function useAppCommands(scope: string) {
  const client = useQueryClient()
  const graphSubmission = useRef<{ fingerprint: string; key: string }>(undefined)
  const invalidateProfileGraphs = () => {
    void client.invalidateQueries({ queryKey: profileTabKeys.graphs(scope) })
  }

  const graphCreate = useMutation({
    mutationFn: (input: Parameters<typeof createGraph>[0]) => {
      graphSubmission.current = submissionKey(graphSubmission.current, input)
      return createGraph(input, { idempotencyKey: graphSubmission.current.key })
    },
    onSuccess() {
      graphSubmission.current = undefined
      void client.invalidateQueries({ queryKey: ['graphs', scope] })
      void client.invalidateQueries({ queryKey: ['graphs', 'discovery'] })
      invalidateProfileGraphs()
    },
  })

  const graphUpdate = useMutation({
    mutationFn: (input: Parameters<typeof updateGraph>[0]) => updateGraph(input, {}),
    onSuccess() {
      void client.invalidateQueries({ queryKey: ['graphs', scope] })
      void client.invalidateQueries({ queryKey: ['graphs', 'discovery'] })
      invalidateProfileGraphs()
    },
  })

  const graphDelete = useMutation({
    mutationFn: (input: Parameters<typeof removeGraph>[0]) => removeGraph(input, {}),
    onSuccess(_data, input) {
      void client.invalidateQueries({ queryKey: ['graphs', scope] })
      void client.invalidateQueries({ queryKey: ['graphs', 'discovery'] })
      client.setQueriesData<VersionedAction[]>({ queryKey: actionKeys.scope(scope) }, (nodes) => nodes?.filter((node) => node.graphUuid !== input.graphUuid))
      void client.invalidateQueries({ queryKey: followingKeys.sources(scope) })
      invalidateProfileGraphs()
    },
  })

  const followUpdate = useMutation({
    meta: { skipFirstLevelInvalidate: true },
    mutationFn: (input: Parameters<typeof setFollowing>[0]) => setFollowing(input, {}),
    onSuccess(sources, input) {
      client.setQueryData(followingKeys.sources(scope), sources)
      if (input.kind === 'problem') {
        void client.invalidateQueries({ queryKey: followingTabKeys.problems(scope) })
        void client.invalidateQueries({ queryKey: followingTabKeys.expressions(scope) })
        void client.invalidateQueries({ queryKey: ['notifications', 'unread'] })
      }
    },
  })

  const profileUpdate = useMutation({
    mutationFn: (input: Parameters<typeof updateProfile>[0]) => updateProfile(input, {}),
    onSuccess(user) {
      useAuthStore.getState().setUser(user)
      void client.invalidateQueries({ queryKey: actionKeys.scope(scope) })
    },
  })

  return {
    graphCreate,
    graphUpdate,
    graphDelete,
    followUpdate,
    profileUpdate,
  }
}
