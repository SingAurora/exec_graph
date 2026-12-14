import { describe, expect, test } from 'bun:test'
import { createDraftSyncRunner } from './draft-sync-runner.ts'

function deferred() {
  let resolve
  const promise = new Promise((res) => {
    resolve = res
  })
  return { promise, resolve }
}

describe('createDraftSyncRunner', () => {
  test('serializes overlapping persist calls so expectedVersion never races into 409', async () => {
    const runner = createDraftSyncRunner()
    let serverVersion = 1
    let clientVersion = 1
    let inFlight = 0
    let maxInFlight = 0
    const versionsSent = []

    const firstGate = deferred()
    let calls = 0

    const saveOnce = async () => {
      calls += 1
      const callIndex = calls
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      versionsSent.push(clientVersion)
      if (callIndex === 1) {
        await firstGate.promise
      }
      // 模拟后端乐观锁校验：若版本不符则冲突失败
      expect(clientVersion).toBe(serverVersion)
      serverVersion += 1
      clientVersion = serverVersion
      inFlight -= 1
      return true
    }

    const p1 = runner.enqueuePersist(saveOnce)
    // 等第一次保存真正发出并进入在途等待状态
    await Promise.resolve()
    // 第一次请求尚未返回时连续触发两次保存，应合并排队并在第一次更新 clientVersion 后再执行
    const p2 = runner.enqueuePersist(saveOnce)
    const p3 = runner.enqueuePersist(saveOnce)

    firstGate.resolve()
    const results = await Promise.all([p1, p2, p3])

    expect(results).toEqual([true, true, true])
    expect(maxInFlight).toBe(1)
    expect(versionsSent).toEqual([1, 2])
    expect(serverVersion).toBe(3)
  })

  test('runExclusive cancels queued saves and runs delete strictly before subsequent save', async () => {
    const runner = createDraftSyncRunner()
    const order = []
    const deleteGate = deferred()

    const delPromise = runner.runExclusive(async () => {
      order.push('delete:start')
      await deleteGate.promise
      order.push('delete:end')
    })

    const savePromise = runner.enqueuePersist(async () => {
      order.push('save')
      return true
    })

    deleteGate.resolve()
    await delPromise
    await savePromise

    expect(order).toEqual(['delete:start', 'delete:end', 'save'])
  })
})
