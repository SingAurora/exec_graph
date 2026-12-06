import { QueryObserver } from '@tanstack/react-query'
import { describe, expect, test } from 'bun:test'
import { createQueryClient } from '../../app/providers/query-client.ts'
import { firstLevelPageCache, stepActivationRefresh } from './query-cache.ts'

describe('first-level page activation refresh', () => {
  test('only triggers refresh when returning to a previously activated page', () => {
    let transition = stepActivationRefresh({ hasBeenActive: false, wasActive: false }, false)
    expect(transition.shouldRefresh).toBe(false)

    // 首次进入页面时交给查询自身的 enabled 懒加载，不重复刷新。
    transition = stepActivationRefresh(transition.state, true)
    expect(transition.shouldRefresh).toBe(false)
    expect(transition.state).toEqual({ hasBeenActive: true, wasActive: true })

    // 同页停留在激活态或切换到其他主栏目时均不触发刷新。
    transition = stepActivationRefresh(transition.state, true)
    expect(transition.shouldRefresh).toBe(false)

    transition = stepActivationRefresh(transition.state, false)
    expect(transition.shouldRefresh).toBe(false)
    expect(transition.state).toEqual({ hasBeenActive: true, wasActive: false })

    // 从其他一级页面切回后触发刷新。
    transition = stepActivationRefresh(transition.state, true)
    expect(transition.shouldRefresh).toBe(true)
    expect(transition.state).toEqual({ hasBeenActive: true, wasActive: true })
  })

  test('subtab switching reuses firstLevelPageCache without refetching, while domain invalidation refreshes active observer only', async () => {
    const client = createQueryClient()
    let activeReads = 0
    let hiddenSubtabReads = 0
    const activeKey = ['profiles', 'user-1', 'expressions']
    const hiddenKey = ['profiles', 'user-1', 'graphs']

    const activeObserver = new QueryObserver(client, {
      queryKey: activeKey,
      queryFn: async () => `expressions-${++activeReads}`,
      ...firstLevelPageCache,
    })
    const hiddenObserver = new QueryObserver(client, {
      queryKey: hiddenKey,
      queryFn: async () => `graphs-${++hiddenSubtabReads}`,
      enabled: false,
      ...firstLevelPageCache,
    })

    const unsubActive = activeObserver.subscribe(() => {})
    const unsubHidden = hiddenObserver.subscribe(() => {})

    try {
      await activeObserver.refetch()
      expect(activeReads).toBe(1)

      // 模拟同页内 staleTime: Infinity：重新挂载或订阅激活查询不会二次请求。
      expect(activeObserver.getCurrentResult().isStale).toBe(false)

      // 离开并切回一级页面时先将活跃查询恢复为 enabled: true，再失效域前缀：只重刷当前激活查询，未激活子 Tab 不发请求。
      activeObserver.setOptions({
        queryKey: activeKey,
        queryFn: async () => `expressions-${++activeReads}`,
        enabled: false,
        ...firstLevelPageCache,
      })
      activeObserver.setOptions({
        queryKey: activeKey,
        queryFn: async () => `expressions-${++activeReads}`,
        enabled: true,
        ...firstLevelPageCache,
      })
      await client.invalidateQueries({ queryKey: ['profiles', 'user-1'] })
      expect(activeReads).toBe(2)
      expect(hiddenSubtabReads).toBe(0)
    } finally {
      unsubActive()
      unsubHidden()
      client.clear()
    }
  })
})
