const PRIMARY_VIEWS = new Set(['home', 'following', 'my', 'settings'])
const TRANSIENT_SUB_VIEWS = new Set(['publish', 'action-create', 'action-edit', 'expression-compose', 'action-archive'])
const MAX_STACK_DEPTH = 20

function normalizeHash(raw: string): string {
  return raw.replace(/^#/, '').trim()
}

function parseHash(raw: string): { view: string; params: URLSearchParams; normalized: string } {
  const normalized = normalizeHash(raw)
  const [view = '', query = ''] = normalized.split('?')
  return { view, params: new URLSearchParams(query), normalized }
}

/** 判断两个地址是否属于同一二级页实体内的原地切换（例如同图切不同观点、搜索页翻页），此类切换不重复压栈。 */
function isSameEntityScope(prev: string, next: string): boolean {
  const a = parseHash(prev)
  const b = parseHash(next)
  if (a.view !== b.view) return false
  if (a.view === 'graph') return a.params.get('graphUuid') === b.params.get('graphUuid')
  if (a.view === 'action') return a.params.get('actionUuid') === b.params.get('actionUuid')
  if (a.view === 'profile') return a.params.get('userUuid') === b.params.get('userUuid')
  if (a.view === 'problem') return a.params.get('problemUuid') === b.params.get('problemUuid')
  if (a.view === 'graph-search') return true
  return false
}

/** 根据路由跳变计算新的应用内返回栈，确保多跳漫游后可步步原路精准退回且不出现返回死循环。 */
export function transitionNavigationStack(
  stack: readonly string[],
  previousRaw: string,
  nextRaw: string,
  options?: { isPop?: boolean },
): string[] {
  const previous = normalizeHash(previousRaw)
  const next = normalizeHash(nextRaw)
  const prevParsed = parseHash(previous)
  const nextParsed = parseHash(next)

  if (PRIMARY_VIEWS.has(nextParsed.view)) {
    return []
  }

  if (options?.isPop) {
    if (stack.length === 0) return []
    if (stack[stack.length - 1] === next) return stack.slice(0, -1)
    const idx = stack.lastIndexOf(next)
    return idx >= 0 ? stack.slice(0, idx) : stack.slice(0, -1)
  }

  // 用户点击浏览器原生后退键恰好回到栈顶时，同步弹出栈顶避免残留。
  if (stack.length > 0 && stack[stack.length - 1] === next) {
    return stack.slice(0, -1)
  }

  if (!previous || previous === next || isSameEntityScope(previous, next)) {
    return [...stack]
  }

  // 进出编辑/写作子流程不改变返回栈，保证编辑完返回原详情后再点返回仍回到更上一级来源。
  if (TRANSIENT_SUB_VIEWS.has(prevParsed.view) || TRANSIENT_SUB_VIEWS.has(nextParsed.view)) {
    return [...stack]
  }

  const nextStack = [...stack]
  if (nextStack.length > 0 && isSameEntityScope(nextStack[nextStack.length - 1], previous)) {
    nextStack[nextStack.length - 1] = previous
  } else {
    nextStack.push(previous)
  }
  return nextStack.length > MAX_STACK_DEPTH ? nextStack.slice(nextStack.length - MAX_STACK_DEPTH) : nextStack
}

/** 当用户直接打开深链、应用内返回栈为空时，提供语义合理的兜底返回目标。 */
export function getFallbackBackHash(currentRaw: string, currentUserUuid: string): string {
  const { view, params } = parseHash(currentRaw)
  if (view === 'action') {
    if (params.get('from') === 'my' && currentUserUuid) return 'my'
    const fromUser = params.get('fromUser')
    if (fromUser) return 'profile?userUuid=' + encodeURIComponent(fromUser)
    return 'home'
  }
  if (view === 'profile') {
    const fromGraph = params.get('fromGraph')
    if (fromGraph) return 'graph?graphUuid=' + encodeURIComponent(fromGraph)
    return 'home'
  }
  if (view === 'problem') {
    if (params.get('from') === 'following' && currentUserUuid) return 'following'
    const graphUuid = params.get('graphUuid')
    if (graphUuid) return 'graph?graphUuid=' + encodeURIComponent(graphUuid)
    return 'home'
  }
  return 'home'
}

/** 解析当前二级页最终的返回目标：优先使用应用内返回栈顶，栈空时回退到语义兜底。 */
export function resolveBackTarget(stack: readonly string[], currentRaw: string, currentUserUuid: string): string {
  if (stack.length > 0) return stack[stack.length - 1]
  return getFallbackBackHash(currentRaw, currentUserUuid)
}

/** 根据返回目标地址生成准确的左上角返回提示文案。 */
export function getBackLabel(targetRaw: string, currentUserUuid: string): string {
  const { view, params } = parseHash(targetRaw)
  if (view === 'my') return '返回我的'
  if (view === 'home') return '返回发现'
  if (view === 'following') return '返回关注'
  if (view === 'settings') return '返回设置'
  if (view === 'graph') {
    if (params.get('nodeUuid')) return '返回观点详情'
    if (params.get('problemUuid')) return '返回问题详情'
    return '返回引文图'
  }
  if (view === 'action') return '返回行动详情'
  if (view === 'problem') return '返回问题详情'
  if (view === 'graph-search') return '返回搜索结果'
  if (view === 'profile') {
    if (currentUserUuid && params.get('userUuid') === currentUserUuid) return '返回我的'
    return '返回主页'
  }
  return '返回上一页'
}
