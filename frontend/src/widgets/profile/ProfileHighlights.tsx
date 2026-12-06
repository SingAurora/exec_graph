import { Pencil, Plus } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type { ActionDocumentMode, ActionNode } from '../../entities/action/model/types'
import { getProfileHighlightCandidates, type ProfileHighlightEntry } from '../../entities/action/lib/profile-highlights'
import type { UserProfile } from '../../entities/profile/model/types'
import { profileHighlightLimit } from '../../entities/profile/model/highlights'
import type { Graph } from '../../entities/graph/model/types'
import { ChooseProfileHighlights } from '../../features/profile-highlights/ui/ChooseProfileHighlights'
import { ProfileHighlightItem } from './ProfileHighlightItem'

/** 主页最多展示五个自主排序的精选表达；优先使用专门的精选接口结果，不受前 50 条行动截断影响。 */
export function ProfileHighlights({ profile, self, actions, graphs, highlightItems, highlightActions = [], highlightGraphs = [], onOpenNode, onOpenGraph }: {
  profile: UserProfile
  self: boolean
  actions: ActionNode[]
  graphs: Graph[]
  highlightItems?: ActionNode[]
  highlightActions?: ActionNode[]
  highlightGraphs?: Graph[]
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenGraph?: (id: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const editRef = useRef<HTMLButtonElement>(null)
  const mergedGraphs = useMemo(() => {
    const byId = new Map<string, Graph>()
    for (const graph of highlightGraphs) byId.set(graph.uuid, graph)
    for (const graph of graphs) if (!byId.has(graph.uuid)) byId.set(graph.uuid, graph)
    return [...byId.values()]
  }, [highlightGraphs, graphs])
  const contextActions = useMemo(() => {
    const byId = new Map<string, ActionNode>()
    for (const action of highlightActions) byId.set(action.uuid, action)
    for (const action of actions) if (!byId.has(action.uuid)) byId.set(action.uuid, action)
    return [...byId.values()]
  }, [actions, highlightActions])
  const entries = useMemo<ProfileHighlightEntry[]>(() => {
    if (highlightItems !== undefined) {
      return highlightItems
        .map((node) => ({ node, markdown: node.expressionMarkdown ?? '' }))
        .filter(({ markdown }) => Boolean(markdown.trim()))
        .slice(0, profileHighlightLimit)
    }
    const candidates = getProfileHighlightCandidates(actions, profile.uuid)
    return [...new Set(profile.highlights?.expressionNodeUuids ?? [])]
      .slice(0, profileHighlightLimit)
      .flatMap((id) => candidates.filter(({ node }) => node.uuid === id))
  }, [actions, highlightItems, profile.highlights?.expressionNodeUuids, profile.uuid])

  if (!self && !entries.length) return null

  return (
    <section className="border-b border-line py-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">精选表达</h3>
        {self && entries.length > 0 && (
          <button ref={editRef} type="button" className="text-button text-xs" onClick={() => setEditing(true)}>
            <Pencil size={13} />
            编辑精选
          </button>
        )}
      </div>
      {!entries.length && (
        <div className="rounded-lg border border-dashed border-line bg-surface/40 px-4 py-5 text-center">
          <p className="text-sm text-muted">挑几条最能代表你想法的表达放在这里，最多 5 条</p>
          <button ref={editRef} type="button" className="quiet-button mt-3 text-xs" onClick={() => setEditing(true)}>
            <Plus size={14} />
            挑选表达
          </button>
        </div>
      )}
      {entries.length > 0 && (
        <ol className="space-y-3">
          {entries.map((entry) => (
            <li key={entry.node.uuid} className="min-w-0">
              <ProfileHighlightItem entry={entry} actions={contextActions} graphs={mergedGraphs} onOpenNode={onOpenNode} onOpenGraph={onOpenGraph} />
            </li>
          ))}
        </ol>
      )}
      {editing && (
        <ChooseProfileHighlights
          userUuid={profile.uuid}
          highlights={profile.highlights}
          initialEntries={entries}
          graphs={mergedGraphs}
          returnFocusRef={editRef}
          onClose={() => setEditing(false)}
        />
      )}
    </section>
  )
}
