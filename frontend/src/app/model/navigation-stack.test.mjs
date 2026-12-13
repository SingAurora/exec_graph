import { describe, expect, test } from 'bun:test'
import {
  getBackLabel,
  resolveBackTarget,
  transitionNavigationStack,
} from './navigation-stack.ts'

describe('in-app navigation back stack', () => {
  test('supports multi-hop round trip with explicit target titles in back labels', () => {
    let stack = []
    stack = transitionNavigationStack(stack, 'home', 'graph?graphUuid=g1')
    expect(stack).toEqual([{ hash: 'home', title: undefined }])

    const exprHash = 'graph?graphUuid=g1&nodeUuid=e1&document=expression'
    stack = transitionNavigationStack(stack, exprHash, 'action?actionUuid=a1', {
      previousTitle: '先炒蛋再下番茄更稳',
    })
    expect(stack).toEqual([
      { hash: 'home', title: undefined },
      { hash: exprHash, title: '先炒蛋再下番茄更稳' },
    ])
    expect(getBackLabel(resolveBackTarget(stack, 'action?actionUuid=a1', 'u1'), 'u1')).toBe('返回观点：先炒蛋再下番茄更稳')

    const firstBack = resolveBackTarget(stack, 'action?actionUuid=a1', 'u1')
    stack = transitionNavigationStack(stack, 'action?actionUuid=a1', firstBack.hash, { isPop: true })
    expect(stack).toEqual([{ hash: 'home', title: undefined }])
    expect(getBackLabel(resolveBackTarget(stack, firstBack.hash, 'u1'), 'u1')).toBe('返回发现')

    stack = transitionNavigationStack(stack, firstBack.hash, 'home', { isPop: true })
    expect(stack).toEqual([])
  })

  test('collapses navigation loops instead of bouncing back and forth', () => {
    // 发现 -> 引文图 g1 (观点 e1) -> 行动 a1 -> 支撑的观点 e1 (绕回 g1)
    let stack = []
    stack = transitionNavigationStack(stack, 'home', 'graph?graphUuid=g1')
    stack = transitionNavigationStack(stack, 'graph?graphUuid=g1&nodeUuid=e1&document=expression', 'action?actionUuid=a1', {
      previousTitle: '先炒蛋再下番茄更稳',
    })
    expect(stack).toHaveLength(2)

    // 从行动 a1 再次点进支撑观点（回到图 g1）时，折叠掉环路，只保留 home
    stack = transitionNavigationStack(stack, 'action?actionUuid=a1', 'graph?graphUuid=g1&nodeUuid=e1&document=expression', {
      previousTitle: '周末中午下锅实测',
    })
    expect(stack).toEqual([{ hash: 'home', title: undefined }])
    expect(getBackLabel(resolveBackTarget(stack, 'graph?graphUuid=g1&nodeUuid=e1&document=expression', 'u1'), 'u1')).toBe('返回发现')
  })

  test('truncates long titles cleanly and formats labels by route type', () => {
    expect(getBackLabel({
      hash: 'action?actionUuid=a1',
      title: '连续五天工作日晚上回家十分钟做完一锅番茄鸡蛋面的实测记录',
    }, 'u1')).toBe('返回行动：连续五天工作日晚上回家十分钟做完…')
    expect(getBackLabel({ hash: 'profile?userUuid=u2', title: '林深' }, 'u1')).toBe('返回主页：林深')
    expect(getBackLabel({ hash: 'graph-search?query=番茄面' }, 'u1')).toBe('返回搜索：番茄面')
  })

  test('does not pollute back stack when entering and leaving edit/compose sub-flows', () => {
    const exprHash = 'graph?graphUuid=g1&nodeUuid=e1&document=expression'
    let stack = [{ hash: 'home' }, { hash: exprHash, title: '先炒蛋再下番茄更稳' }]

    stack = transitionNavigationStack(stack, 'action?actionUuid=a1', 'action-edit?actionUuid=a1')
    expect(stack).toEqual([{ hash: 'home' }, { hash: exprHash, title: '先炒蛋再下番茄更稳' }])
    stack = transitionNavigationStack(stack, 'action-edit?actionUuid=a1', 'action?actionUuid=a1')
    expect(stack).toEqual([{ hash: 'home' }, { hash: exprHash, title: '先炒蛋再下番茄更稳' }])
  })

  test('falls back sensibly when deep link is opened directly with an empty stack', () => {
    expect(resolveBackTarget([], 'action?actionUuid=a1&from=my', 'u1').hash).toBe('my')
    expect(resolveBackTarget([], 'action?actionUuid=a1&fromUser=u2', '').hash).toBe('profile?userUuid=u2')
    expect(resolveBackTarget([], 'action?actionUuid=a1', 'u1').hash).toBe('home')
    expect(resolveBackTarget([], 'graph?graphUuid=g1', 'u1').hash).toBe('home')
    expect(resolveBackTarget([], 'problem?graphUuid=g1&problemUuid=p1', 'u1').hash).toBe('graph?graphUuid=g1')
  })
})
