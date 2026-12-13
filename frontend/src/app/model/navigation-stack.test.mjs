import { describe, expect, test } from 'bun:test'
import {
  getBackLabel,
  resolveBackTarget,
  transitionNavigationStack,
} from './navigation-stack.ts'

describe('in-app navigation back stack', () => {
  test('supports multi-hop round trip: 发现 -> 引文图观点详情 -> 行动详情 -> 返回观点详情 -> 返回发现', () => {
    let stack = []
    // 发现 -> 引文图
    stack = transitionNavigationStack(stack, 'home', 'graph?graphUuid=g1')
    expect(stack).toEqual(['home'])

    // 图内静默打开观点详情后，点击行动依据跳转行动详情
    const exprHash = 'graph?graphUuid=g1&nodeUuid=e1&document=expression'
    stack = transitionNavigationStack(stack, exprHash, 'action?actionUuid=a1')
    expect(stack).toEqual(['home', exprHash])
    expect(resolveBackTarget(stack, 'action?actionUuid=a1', 'u1')).toBe(exprHash)
    expect(getBackLabel(resolveBackTarget(stack, 'action?actionUuid=a1', 'u1'), 'u1')).toBe('返回观点详情')

    // 行动详情点击左上角返回 -> 精准回到刚才的观点详情
    const firstBack = resolveBackTarget(stack, 'action?actionUuid=a1', 'u1')
    stack = transitionNavigationStack(stack, 'action?actionUuid=a1', firstBack, { isPop: true })
    expect(stack).toEqual(['home'])
    expect(resolveBackTarget(stack, firstBack, 'u1')).toBe('home')
    expect(getBackLabel(resolveBackTarget(stack, firstBack, 'u1'), 'u1')).toBe('返回发现')

    // 引文图再点左上角返回 -> 回到发现并清空栈
    stack = transitionNavigationStack(stack, firstBack, 'home', { isPop: true })
    expect(stack).toEqual([])
  })

  test('does not pollute back stack when entering and leaving edit/compose sub-flows', () => {
    const exprHash = 'graph?graphUuid=g1&nodeUuid=e1&document=expression'
    let stack = ['home', exprHash]

    // 行动详情 -> 编辑行动 -> 保存回行动详情
    stack = transitionNavigationStack(stack, 'action?actionUuid=a1', 'action-edit?actionUuid=a1')
    expect(stack).toEqual(['home', exprHash])
    stack = transitionNavigationStack(stack, 'action-edit?actionUuid=a1', 'action?actionUuid=a1')
    expect(stack).toEqual(['home', exprHash])
  })

  test('supports action detail -> supported expression -> back to action -> back to my', () => {
    let stack = []
    stack = transitionNavigationStack(stack, 'my', 'action?actionUuid=a1')
    stack = transitionNavigationStack(stack, 'action?actionUuid=a1', 'graph?graphUuid=g2&nodeUuid=e2&document=expression')
    expect(stack).toEqual(['my', 'action?actionUuid=a1'])
    expect(getBackLabel(resolveBackTarget(stack, 'graph?graphUuid=g2&nodeUuid=e2&document=expression', 'u1'), 'u1')).toBe('返回行动详情')

    stack = transitionNavigationStack(stack, 'graph?graphUuid=g2&nodeUuid=e2&document=expression', 'action?actionUuid=a1', { isPop: true })
    expect(stack).toEqual(['my'])
    expect(getBackLabel(resolveBackTarget(stack, 'action?actionUuid=a1', 'u1'), 'u1')).toBe('返回我的')
  })

  test('syncs stack when browser back button lands on stack top and resets on primary tab switch', () => {
    let stack = ['following', 'graph?graphUuid=g1']
    // 浏览器后退回到栈顶
    stack = transitionNavigationStack(stack, 'profile?userUuid=u2', 'graph?graphUuid=g1')
    expect(stack).toEqual(['following'])

    // 切到一级主 Tab（我的）清空返回栈
    stack = transitionNavigationStack(stack, 'graph?graphUuid=g1', 'my')
    expect(stack).toEqual([])
  })

  test('falls back sensibly when deep link is opened directly with an empty stack', () => {
    expect(resolveBackTarget([], 'action?actionUuid=a1&from=my', 'u1')).toBe('my')
    expect(resolveBackTarget([], 'action?actionUuid=a1&fromUser=u2', '')).toBe('profile?userUuid=u2')
    expect(resolveBackTarget([], 'action?actionUuid=a1', 'u1')).toBe('home')
    expect(resolveBackTarget([], 'graph?graphUuid=g1', 'u1')).toBe('home')
    expect(resolveBackTarget([], 'problem?graphUuid=g1&problemUuid=p1', 'u1')).toBe('graph?graphUuid=g1')
  })
})
