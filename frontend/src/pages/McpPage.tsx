import { McpHubPanel } from '../widgets/mcp/McpHubPanel'

type McpPageProps = {
  userUuid: string
  active?: boolean
}

/** 独立「MCP 接入」一级页面。 */
export function McpPage({ userUuid, active = true }: McpPageProps) {
  return (
    <McpHubPanel userUuid={userUuid} active={active} />
  )
}
