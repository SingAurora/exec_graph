import { readAuthToken } from './auth-token'
import { resolveBackendOrigin } from './backend-origin'
import type { BusinessAPIPath, BusinessRequestOptions } from './client'
import { API_REQUEST_DEFAULTS } from './contracts'
import { BusinessRequestError } from './errors'

export type RawSSEFrame = {
  event: string
  data: string
}

/** 从累积的 SSE 文本缓冲区切分出所有完整帧（空行分隔），并保留尾部尚未到达的半帧。 */
export function parseSSEFrames(buffer: string): { frames: RawSSEFrame[]; rest: string } {
  const normalized = buffer.replace(/\r\n/g, '\n')
  const parts = normalized.split('\n\n')
  const rest = parts.pop() ?? ''
  const frames: RawSSEFrame[] = []

  for (const block of parts) {
    if (!block.trim()) continue
    let event = 'message'
    const dataLines: string[] = []
    for (const line of block.split('\n')) {
      if (!line || line.startsWith(':')) continue
      if (line.startsWith('event:')) {
        event = line.slice(6).trim()
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart())
      }
    }
    if (dataLines.length > 0) {
      frames.push({ event, data: dataLines.join('\n') })
    }
  }
  return { frames, rest }
}

/** 提交业务 POST 请求并以 SSE 消费实时事件流；若前置鉴权或参数校验失败，按标准 JSON 错误外壳分类上抛。 */
export async function postBusinessSSE<TEvent, TBody>(
  path: BusinessAPIPath,
  body: TBody,
  onEvent: (event: TEvent) => void,
  options: BusinessRequestOptions = {},
): Promise<void> {
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(), options.timeoutMs ?? API_REQUEST_DEFAULTS.timeoutMs)
  const signal = options.signal ? AbortSignal.any([options.signal, timeout.signal]) : timeout.signal
  const base = resolveBackendOrigin()
  try {
    if (!/^\/api\/commands\/[a-z][a-z-]*\/[a-z][A-Za-z0-9-]*(?:\/[a-z][A-Za-z0-9-]*)?$/.test(path)) {
      throw new BusinessRequestError('接口路径不合法', 'protocol')
    }
    const url = new URL(path, base)
    const headers = new Headers({
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
    })
    const token = readAuthToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)
    if (options.idempotencyKey) headers.set('Idempotency-Key', options.idempotencyKey)

    const response = await fetch(url, {
      method: 'POST',
      credentials: 'omit',
      headers,
      signal,
      body: JSON.stringify(body),
    })
    const requestId = response.headers.get('X-Request-Id') ?? undefined
    const contentType = (response.headers.get('Content-Type') ?? '').toLowerCase()

    // 前置鉴权/限流/校验失败或服务端降级返回标准 JSON 外壳
    if (!response.ok || contentType.includes('application/json')) {
      let payload: unknown
      try {
        payload = await response.json()
      } catch {
        throw new BusinessRequestError(`请求失败（${response.status}）`, 'protocol', response.status, undefined, requestId)
      }
      if (payload && typeof payload === 'object' && 'code' in payload && 'msg' in payload && 'data' in payload) {
        if (!response.ok || payload.code !== 0) {
          throw new BusinessRequestError(
            String(payload.msg || `请求失败（${response.status}）`),
            'business',
            response.status,
            typeof payload.code === 'number' ? payload.code : undefined,
            requestId,
            payload.data,
          )
        }
        onEvent({ type: 'result', result: payload.data } as TEvent)
        return
      }
      throw new BusinessRequestError('服务响应格式不正确', 'protocol', response.status, undefined, requestId)
    }

    if (!response.body) {
      throw new BusinessRequestError('流式响应不可用', 'protocol', response.status, undefined, requestId)
    }
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { value, done } = await reader.read()
      if (value) {
        buffer += decoder.decode(value, { stream: true })
        const parsed = parseSSEFrames(buffer)
        buffer = parsed.rest
        for (const frame of parsed.frames) {
          const parsedData = JSON.parse(frame.data) as TEvent
          onEvent(parsedData)
        }
      }
      if (done) break
    }
    buffer += decoder.decode()
    if (buffer.trim()) {
      const parsed = parseSSEFrames(`${buffer}\n\n`)
      for (const frame of parsed.frames) {
        const parsedData = JSON.parse(frame.data) as TEvent
        onEvent(parsedData)
      }
    }
  } catch (error) {
    if (options.signal?.aborted) throw new BusinessRequestError('请求已取消', 'cancelled')
    if (timeout.signal.aborted) throw new BusinessRequestError('请求超时，请重试', 'timeout')
    if (error instanceof BusinessRequestError) throw error
    throw new BusinessRequestError('网络连接失败，请重试', 'network')
  } finally {
    clearTimeout(timer)
  }
}
