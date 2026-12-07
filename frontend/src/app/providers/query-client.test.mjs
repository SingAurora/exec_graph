import { describe, expect, test } from 'bun:test'
import { createQueryClient } from './query-client.ts'
import { BusinessRequestError } from '../../shared/api/errors.ts'
import { graphKeys } from '../../entities/graph/api/graphs.ts'
import { QueryObserver } from '@tanstack/react-query'
import { useAuthStore } from '../../features/auth/model/auth-store.ts'

describe('application Query cache and retry policy', () => {
  test('an expired write cancels account reads and removes private caches without retrying', async () => {
    const client = createQueryClient()
    try {
      useAuthStore.setState({ status: 'signed-in', user: { uuid: 'jo' } })
      client.setQueryData(graphKeys.detail('jo', 'g'), ['private-graph'])
      const mutation = client.getMutationCache().build(client, { mutationFn: async () => { throw new BusinessRequestError('请重新登录', 'business', 401, 10002) } })
      await expect(mutation.execute({})).rejects.toMatchObject({ code: 10002 })
      await Promise.resolve()
      expect(useAuthStore.getState().status).toBe('signed-out')
      expect(client.getQueryData(graphKeys.detail('jo', 'g'))).toBeUndefined()
    } finally { client.clear() }
  })
  test('deduplicates in-flight reads, does not retain stale data and isolates account scopes', async () => {
    const client = createQueryClient()
    let reads = 0
    const options = { queryKey: graphKeys.detail('jo', 'g'), queryFn: async () => { reads++; await Promise.resolve(); return ['jo-graph'] } }
    try {
      expect(await Promise.all([client.fetchQuery(options), client.fetchQuery(options)])).toEqual([['jo-graph'], ['jo-graph']])
      await client.fetchQuery(options)
      expect(reads).toBe(2)
      expect(client.getQueryData(graphKeys.detail('lin', 'g'))).toBeUndefined()
      await client.invalidateQueries({ queryKey: options.queryKey })
      await client.fetchQuery(options)
      expect(reads).toBe(3)
    } finally { client.clear() }
  })

  test('retries transient reads once; never retries conflicts, cancellations or mutations', async () => {
    const client = createQueryClient()
    let reads = 0
    try {
      await expect(client.fetchQuery({ queryKey: ['transient'], retryDelay: 0, queryFn: () => { reads++; throw new BusinessRequestError('断线', 'network') } })).rejects.toThrow('断线')
      expect(reads).toBe(2)
      for (const error of [new BusinessRequestError('冲突', 'business', 409, 10005), new BusinessRequestError('取消', 'cancelled'), new BusinessRequestError('无权限', 'business', 403, 10003)]) {
        let count = 0
        await expect(client.fetchQuery({ queryKey: [error.message], retryDelay: 0, queryFn: () => { count++; throw error } })).rejects.toBe(error)
        expect(count).toBe(1)
      }
      let writes = 0
      const mutation = client.getMutationCache().build(client, { mutationFn: async () => { writes++; throw new BusinessRequestError('断线', 'network') } })
      await expect(mutation.execute({})).rejects.toThrow('断线')
      expect(writes).toBe(1)
    } finally { client.clear() }
  })

  test('forwards cancellation to a consumed signal and does not store late data', async () => {
    const client = createQueryClient()
    let signal
    try {
      const promise = client.fetchQuery({ queryKey: ['cancel'], queryFn: (context) => {
        signal = context.signal
        return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('cancelled')), { once: true }))
      } })
      await client.cancelQueries({ queryKey: ['cancel'] })
      await expect(promise).rejects.toThrow()
      expect(signal.aborted).toBe(true)
      expect(client.getQueryData(['cancel'])).toBeUndefined()
    } finally { client.clear() }
  })

  test('resetting an observed session removes old data without disconnecting later writes', async () => {
    const client = createQueryClient()
    const queryKey = graphKeys.detail('jo', 'g')
    const observer = new QueryObserver(client, { queryKey, queryFn: async () => ['server-graph'] })
    const seen = []
    const unsubscribe = observer.subscribe((result) => seen.push(result.data))
    try {
      await observer.refetch()
      client.setQueryData(queryKey, ['old-account-data'])
      await client.cancelQueries()
      await client.resetQueries()
      expect(seen).toContain(undefined)
      expect(observer.getCurrentResult().data).toEqual(['server-graph'])
      client.setQueryData(queryKey, ['newly-created-graph'])
      expect(observer.getCurrentResult().data).toEqual(['newly-created-graph'])
    } finally { unsubscribe(); client.clear() }
  })

  test('retains cached query data across brief unmounts while still refetching on remount', async () => {
    const client = createQueryClient()
    let reads = 0
    const queryKey = ['strict-mode-remount']
    const options = {
      queryKey,
      queryFn: async () => `data-${++reads}`,
    }

    const firstObserver = new QueryObserver(client, options)
    const unsubFirst = firstObserver.subscribe(() => {})
    try {
      await firstObserver.refetch()
      expect(reads).toBe(1)
      expect(client.getQueryData(queryKey)).toBe('data-1')

      // 模拟短暂卸载（如严格模式双挂载或切换排序条件）：缓存数据不会在微任务/宏任务后被立刻清除。
      unsubFirst()
      await new Promise((resolve) => globalThis.setTimeout(resolve, 0))
      expect(client.getQueryData(queryKey)).toBe('data-1')

      // 重新挂载观察者时先保有旧数据，同时受 refetchOnMount: 'always' 驱动触发一次最新读取。
      const secondObserver = new QueryObserver(client, options)
      let resolveUnsub = () => {}
      resolveUnsub = secondObserver.subscribe(() => {})
      try {
        expect(secondObserver.getCurrentResult().data).toBe('data-1')
        await new Promise((resolve) => globalThis.setTimeout(resolve, 0))
        expect(reads).toBe(2)
        expect(secondObserver.getCurrentResult().data).toBe('data-2')
      } finally {
        resolveUnsub()
      }
    } finally {
      unsubFirst()
      client.clear()
    }
  })
})
