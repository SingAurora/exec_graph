import { describe, expect, test } from 'bun:test'
import { buildMcpClientConfigJson, maskMcpToken } from './mcpGuideData.ts'

describe('MCP config JSON & token masking', () => {
  test('embeds resolved endpoint and token into client config JSON', () => {
    const json = JSON.parse(buildMcpClientConfigJson('http://127.0.0.1:8080/mcp', 'eg_mcp_test'))
    expect(json.mcpServers['exec-graph'].url).toBe('http://127.0.0.1:8080/mcp')
    expect(json.mcpServers['exec-graph'].headers.Authorization).toBe('Bearer eg_mcp_test')
  })

  test('masks reusable MCP token cleanly while keeping prefix and tail', () => {
    expect(maskMcpToken('eg_mcp_092cdf8ae8446478b642de60b53853335c7f6fdf3351690e')).toBe('eg_mcp_092c••••••••••••690e')
    expect(maskMcpToken('', 'eg_mcp_092cdf8a')).toBe('eg_mcp_092cdf8a••••')
  })
})
