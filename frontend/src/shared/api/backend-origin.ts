/** 浏览器本地保存的自定义后端基址（如 http://127.0.0.1:8080）；留空表示使用当前站点同源地址。 */
export const BACKEND_ORIGIN_STORAGE_KEY = 'exec_graph_backend_origin'

const listeners = new Set<() => void>()
let storageBound = false

function notifyListeners() {
  for (const listener of listeners) listener()
}

function ensureStorageListener() {
  if (storageBound || typeof window === 'undefined') return
  storageBound = true
  window.addEventListener('storage', (event) => {
    if (event.key === BACKEND_ORIGIN_STORAGE_KEY || event.key === null) {
      notifyListeners()
    }
  })
}

/** 规范化用户输入的后端地址，提取标准 origin（协议 + 主机 + 端口）；留空返回空字符串。 */
export function normalizeBackendOrigin(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error('请输入有效的 http:// 或 https:// 后端地址')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('后端地址仅支持 http:// 或 https:// 协议')
  }
  return parsed.origin
}

/** 读取已配置的自定义后端 origin；未配置或格式无效时返回空字符串。 */
export function readCustomBackendOrigin(): string {
  try {
    const raw = globalThis.localStorage?.getItem(BACKEND_ORIGIN_STORAGE_KEY) ?? ''
    return normalizeBackendOrigin(raw)
  } catch {
    return ''
  }
}

/** 保存自定义后端 origin（传空字符串即恢复默认同源），并通知页面内订阅者刷新。 */
export function writeCustomBackendOrigin(raw: string): string {
  const normalized = normalizeBackendOrigin(raw)
  try {
    if (normalized) globalThis.localStorage?.setItem(BACKEND_ORIGIN_STORAGE_KEY, normalized)
    else globalThis.localStorage?.removeItem(BACKEND_ORIGIN_STORAGE_KEY)
  } catch {
    // 浏览器禁用本地存储时忽略持久化失败
  }
  notifyListeners()
  return normalized
}

/** 订阅后端地址变化（配合 useSyncExternalStore 使用）。 */
export function subscribeBackendOrigin(listener: () => void): () => void {
  ensureStorageListener()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** 解析当前生效的后端 origin：优先使用测试账号配置的自定义地址，否则回退当前站点同源。 */
export function resolveBackendOrigin(fallbackOrigin?: string): string {
  const custom = readCustomBackendOrigin()
  if (custom) return custom
  if (fallbackOrigin) return fallbackOrigin
  return globalThis.location?.origin ?? ''
}

/**
 * 解析发往后端的相对路径（仅限 `/api/` 或 `/mcp` 路径，不改写前端静态资源如 `/assets/...`）：
 * - 默认同源模式下保持原样，不改变既有相对路径；
 * - 配置了自定义后端地址时自动补全为完整后端 URL。
 */
export function resolveBackendUrl(pathOrUrl: string, customOrigin = readCustomBackendOrigin()): string {
  if (!pathOrUrl || !(pathOrUrl.startsWith('/api/') || pathOrUrl === '/mcp' || pathOrUrl.startsWith('/mcp/'))) {
    return pathOrUrl
  }
  if (!customOrigin) return pathOrUrl
  return `${customOrigin}${pathOrUrl}`
}

/** 由当前生效的后端基址直接推导 MCP 服务地址（`<backendOrigin>/mcp`）。 */
export function resolveMcpEndpointUrl(fallbackOrigin?: string): string {
  const origin = resolveBackendOrigin(fallbackOrigin)
  return origin ? `${origin}/mcp` : '/mcp'
}

export type BackendHealthResult = {
  ok: boolean
  latencyMs: number
  message: string
}

/** 探测指定后端基址的 `/api/commands/system/health` 连通性。 */
export async function checkBackendHealth(targetOrigin: string): Promise<BackendHealthResult> {
  const origin = targetOrigin.trim() ? normalizeBackendOrigin(targetOrigin) : (globalThis.location?.origin ?? '')
  const url = origin ? `${origin}/api/commands/system/health` : '/api/commands/system/health'
  const startedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)
  try {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    const latencyMs = Math.max(1, Date.now() - startedAt)
    if (!response.ok) {
      return { ok: false, latencyMs, message: `服务返回异常状态（HTTP ${response.status}）` }
    }
    const payload = await response.json().catch(() => null)
    if (!payload || typeof payload !== 'object' || (payload as { code?: unknown }).code !== 0) {
      return { ok: false, latencyMs, message: '接口响应格式不是有效的引序后端服务' }
    }
    return { ok: true, latencyMs, message: `连接正常（${latencyMs} ms）` }
  } catch (error) {
    const latencyMs = Math.max(1, Date.now() - startedAt)
    if (controller.signal.aborted) {
      return { ok: false, latencyMs, message: '连接超时（5 秒无响应）' }
    }
    return {
      ok: false,
      latencyMs,
      message: error instanceof Error && error.message ? `无法连接后端：${error.message}` : '无法连接后端，请检查地址或跨域配置',
    }
  } finally {
    clearTimeout(timer)
  }
}
