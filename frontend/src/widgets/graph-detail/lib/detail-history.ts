export type GraphDetailTarget =
  | { kind: 'problem'; uuid: string }
  | { kind: 'expression'; uuid: string }

export type GraphDetailHistoryEntry = GraphDetailTarget & {
  scrollTop: number
}

const MAX_DETAIL_HISTORY = 24

/** 在图详情右侧子视图间跳转时压入上一级页面与滚动位置；同目标不重复压栈，重复环路自动折叠。 */
export function pushGraphDetailHistory(
  stack: GraphDetailHistoryEntry[],
  current: GraphDetailTarget | null,
  next: GraphDetailTarget,
  scrollTop: number,
): GraphDetailHistoryEntry[] {
  if (!current) return []
  if (current.kind === next.kind && current.uuid === next.uuid) return stack

  // 若目标已存在于历史栈中，直接回退截断到该位置之前，避免 A -> B -> A 无限循环栈
  const existingIdx = stack.findIndex((item) => item.kind === next.kind && item.uuid === next.uuid)
  if (existingIdx >= 0) {
    return stack.slice(0, existingIdx)
  }

  const nextStack = [...stack, { ...current, scrollTop: Math.max(0, scrollTop) }]
  return nextStack.length > MAX_DETAIL_HISTORY ? nextStack.slice(-MAX_DETAIL_HISTORY) : nextStack
}

/** 从详情返回栈弹出上一级目标与待恢复的滚动位置。 */
export function popGraphDetailHistory(stack: GraphDetailHistoryEntry[]): {
  entry: GraphDetailHistoryEntry | null
  rest: GraphDetailHistoryEntry[]
} {
  if (stack.length === 0) return { entry: null, rest: stack }
  return {
    entry: stack[stack.length - 1],
    rest: stack.slice(0, -1),
  }
}
