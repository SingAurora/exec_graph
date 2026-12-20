import { describe, expect, test } from 'bun:test'
import { buildMcpClientConfigJson, mcpPromptRecipes, mcpToolGroups } from './mcpGuideData.ts'

describe('mcpGuideData', () => {
  test('builds valid Streamable HTTP MCP client config JSON with placeholder or real token', () => {
    const placeholder = JSON.parse(buildMcpClientConfigJson('https://exec-graph.example/mcp'))
    expect(placeholder.mcpServers['exec-graph'].transport).toBe('http')
    expect(placeholder.mcpServers['exec-graph'].url).toBe('https://exec-graph.example/mcp')
    expect(placeholder.mcpServers['exec-graph'].headers.Authorization).toContain('Bearer ')

    const withToken = JSON.parse(buildMcpClientConfigJson('http://localhost:5173/mcp', 'eg_mcp_abc123'))
    expect(withToken.mcpServers['exec-graph'].headers.Authorization).toBe('Bearer eg_mcp_abc123')
  })

  test('lists core tool groups and prompt recipes', () => {
    expect(mcpToolGroups.length).toBe(3)
    expect(mcpPromptRecipes.length).toBeGreaterThanOrEqual(3)
  })
})
