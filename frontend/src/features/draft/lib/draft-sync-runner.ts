/**
 * 串行化云端草稿的 save / delete 异步操作，保证同一时间至多只有一条写请求在途，
 * 避免快速连续编辑、防抖到期与 flush/discard 并发发送相同的 expectedVersion 引发 409 假冲突。
 */
export function createDraftSyncRunner() {
  let chain: Promise<void> = Promise.resolve()
  let pendingPersist: (() => Promise<boolean>) | null = null
  let persistLoopPromise: Promise<boolean> | null = null

  const enqueuePersist = (task: () => Promise<boolean>): Promise<boolean> => {
    pendingPersist = task
    if (persistLoopPromise) {
      return persistLoopPromise
    }
    let lastResult = true
    const run = chain.then(async () => {
      while (pendingPersist) {
        const next = pendingPersist
        pendingPersist = null
        lastResult = await next()
      }
      return lastResult
    })
    persistLoopPromise = run.finally(() => {
      persistLoopPromise = null
    })
    chain = persistLoopPromise.then(() => undefined, () => undefined)
    return persistLoopPromise
  }

  const runExclusive = <T>(task: () => Promise<T>): Promise<T> => {
    // 独占操作（如清空/删除/重置）取消尚未执行的排队保存，等待在途请求完成后串行执行。
    pendingPersist = null
    const run = chain.then(() => task())
    chain = run.then(() => undefined, () => undefined)
    return run
  }

  return {
    enqueuePersist,
    runExclusive,
  }
}
