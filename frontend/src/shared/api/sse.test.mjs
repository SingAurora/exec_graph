import { describe, expect, it } from 'bun:test'
import { parseSSEFrames } from './sse.ts'

describe('parseSSEFrames', () => {
  it('正确切分多帧 SSE 事件并保留尾部未完成半帧', () => {
    const chunk1 = 'event: tool_start\ndata: {"type":"tool_start","tool":"search_my_actions"}\n\n'
      + 'event: tool_done\ndata: {"type":"tool_done","summary":"命中 1 条"}\n\n'
      + 'event: result\ndata: {"type":"res'

    const first = parseSSEFrames(chunk1)
    expect(first.frames).toEqual([
      { event: 'tool_start', data: '{"type":"tool_start","tool":"search_my_actions"}' },
      { event: 'tool_done', data: '{"type":"tool_done","summary":"命中 1 条"}' },
    ])
    expect(first.rest).toBe('event: result\ndata: {"type":"res')

    const second = parseSSEFrames(`${first.rest}ult"}\r\n\r\n`)
    expect(second.frames).toEqual([
      { event: 'result', data: '{"type":"result"}' },
    ])
    expect(second.rest).toBe('')
  })
})
