import { describe, expect, test } from 'bun:test'
import { buildMcpClientConfigJson, maskMcpToken, resolveMcpEndpointUrl } from './mcpGuideData.ts'

describe('MCP endpoint resolution & config JSON', () => {
  test('uses fixed origin or envUrl in production and ignores devOverride', () => {
    expect(resolveMcpEndpointUrl({
      isDev: false,
      origin: 'https://execgraph.example.com',
      devOverride: 'http://127.0.0.1:8080/mcp',
    })).toBe('https://execgraph.example.com/mcp')

    expect(resolveMcpEndpointUrl({
      isDev: false,
      origin: 'https://execgraph.example.com',
      envUrl: 'https://mcp.execgraph.example.com/mcp',
      devOverride: 'http://127.0.0.1:8080/mcp',
    })).toBe('https://mcp.execgraph.example.com/mcp')
  })

  test('allows custom dev override in development mode and falls back cleanly when cleared', () => {
    expect(resolveMcpEndpointUrl({
      isDev: true,
      origin: 'http://localhost:5173',
      devOverride: '  http://127.0.0.1:8080/mcp  ',
    })).toBe('http://127.0.0.1:8080/mcp')

    expect(resolveMcpEndpointUrl({
      isDev: true,
      origin: 'http://localhost:5173',
      devOverride: '   ',
    })).toBe('http://localhost:5173/mcp')
  })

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
