import type { PublishMcpDraftResult } from '../entities/mcp/api/mcp'
import { McpDraftsPanel } from '../widgets/mcp/McpDraftsPanel'

type DraftsPageProps = {
  userUuid: string
  active?: boolean
  selectedDraftUuid?: string
  onSelectDraft: (draftUuid: string | null) => void
  onPublished: (result: PublishMcpDraftResult) => void
}

/** 独立「草稿」集中管理一级页面。 */
export function DraftsPage({ userUuid, active = true, selectedDraftUuid, onSelectDraft, onPublished }: DraftsPageProps) {
  return (
    <McpDraftsPanel
      userUuid={userUuid}
      active={active}
      selectedDraftUuid={selectedDraftUuid}
      onSelectDraft={onSelectDraft}
      onPublished={onPublished}
    />
  )
}
