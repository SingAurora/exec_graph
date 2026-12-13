const PRIMARY_VIEWS = new Set(['home', 'following', 'my', 'settings'])
const TRANSIENT_SUB_VIEWS = new Set(['publish', 'action-create', 'action-edit', 'expression-compose', 'action-archive'])
const MAX_STACK_DEPTH = 20
const MAX_LABEL_TITLE_RUNES = 16

/** 返回栈条目：记录精确跳转地址和离开该页时的业务标题，用于展示清晰的返回提示。 */
export type NavigationEntry = {
  hash: string
  title?: string
}

function normalizeHash(raw: string): string {
  return raw.replace(/^#/, '').trim()
}

function parseHash(raw: string): { view: string; params: URLSearchParams; normalized: string } {
  const normalized = normalizeHash(raw)
  const [view = '', query = ''] = normalized.split('?')
  return { view, params: new URLSearchParams(query), normalized }
}

function truncateTitle(raw: string): string {
  const trimmed = raw.trim()
  const runes = [...trimmed]
  if (runes.length <= MAX_LABEL_TITLE_RUNES) return trimmed
  return runes.slice(0, MAX_LABEL_TITLE_RUNES).join('') + '…'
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

/** 查找栈中是否已存在目标页面（精确匹配优先，其次匹配同一二级实体），用于防循环折叠。 */
function findLoopIndex(stack: readonly NavigationEntry[], targetHash: string): number {
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    if (stack[i].hash === targetHash) return i
  }
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    if (isSameEntityScope(stack[i].hash, targetHash)) return i
  }
  return -1
}

/** 根据路由跳变计算新的应用内返回栈：支持防循环折叠、编辑子流程透传与一级主 Tab 自动复位。 */
export function transitionNavigationStack(
  stack: readonly NavigationEntry[],
  previousRaw: string,
  nextRaw: string,
  options?: { isPop?: boolean; previousTitle?: string },
): NavigationEntry[] {
  const previous = normalizeHash(previousRaw)
  const next = normalizeHash(nextRaw)
  const prevParsed = parseHash(previous)
  const nextParsed = parseHash(next)

  if (PRIMARY_VIEWS.has(nextParsed.view)) {
    return []
  }

  if (options?.isPop) {
    if (stack.length === 0) return []
    if (stack[stack.length - 1].hash === next) return stack.slice(0, -1)
    const idx = findLoopIndex(stack, next)
    return idx >= 0 ? stack.slice(0, idx) : stack.slice(0, -1)
  }

  // 网状漫游绕回栈中已访问过的页面（或按浏览器后退回到栈顶）时，直接折叠掉中间环路，杜绝来回打转。
  const loopIdx = findLoopIndex(stack, next)
  if (loopIdx >= 0) {
    return stack.slice(0, loopIdx)
  }

  if (!previous || previous === next || isSameEntityScope(previous, next)) {
    return [...stack]
  }

  // 进出编辑/写作子流程不改变返回栈，保证编辑完返回原详情后再点返回仍回到更上一级来源。
  if (TRANSIENT_SUB_VIEWS.has(prevParsed.view) || TRANSIENT_SUB_VIEWS.has(nextParsed.view)) {
    return [...stack]
  }

  const entry: NavigationEntry = {
    hash: previous,
    title: options?.previousTitle?.trim() || undefined,
  }
  const nextStack = [...stack]
  if (nextStack.length > 0 && isSameEntityScope(nextStack[nextStack.length - 1].hash, previous)) {
    nextStack[nextStack.length - 1] = entry
  } else {
    nextStack.push(entry)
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
export function resolveBackTarget(stack: readonly NavigationEntry[], currentRaw: string, currentUserUuid: string): NavigationEntry {
  if (stack.length > 0) return stack[stack.length - 1]
  return { hash: getFallbackBackHash(currentRaw, currentUserUuid) }
}

/** 根据返回目标地址与业务标题生成明确的左上角返回提示文案。 */
export function getBackLabel(target: NavigationEntry | string, currentUserUuid: string): string {
  const entry: NavigationEntry = typeof target === 'string' ? { hash: target } : target
  const { view, params } = parseHash(entry.hash)
  const title = entry.title?.trim() ? truncateTitle(entry.title) : ''

  if (view === 'my') return '返回我的'
  if (view === 'home') return '返回发现'
  if (view === 'following') return '返回关注'
  if (view === 'settings') return '返回设置'
  if (view === 'graph') {
    if (params.get('nodeUuid')) return title ? `返回观点：${title}` : '返回观点详情'
    if (params.get('problemUuid')) return title ? `返回问题：${title}` : '返回问题详情'
    return title ? `返回引文图：${title}` : '返回引文图'
  }
  if (view === 'action') return title ? `返回行动：${title}` : '返回行动详情'
  if (view === 'problem') return title ? `返回问题：${title}` : '返回问题详情'
  if (view === 'graph-search') {
    const keyword = params.get('query')?.trim()
    return keyword ? `返回搜索：${truncateTitle(keyword)}` : '返回搜索结果'
  }
  if (view === 'profile') {
    if (currentUserUuid && params.get('userUuid') === currentUserUuid) return '返回我的'
    return title ? `返回主页：${title}` : '返回主页'
  }
  return '返回上一页'
}
