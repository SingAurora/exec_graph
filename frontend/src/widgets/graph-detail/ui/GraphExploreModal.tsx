import type {ReactNode} from 'react'
import {Plus, X} from 'lucide-react'
import {Dialog} from 'radix-ui'
import type {ActionNode} from '../../../entities/action/model/types'
import type {Graph} from '../../../entities/graph/model/types'
import {GraphAvatar} from '../../../entities/graph/ui/GraphAvatar'
import type {UserProfile} from '../../../entities/profile/model/types'
import {ListEmptyState} from '../../../shared/ui/empty-state/EmptyState'
import type {GraphBackgroundPreferences} from '../../../shared/ui/graph-background/model'
import {ActionReadingPane} from '../../action-detail/ui/ActionReadingPane'
import {ActionGraph} from '../../action-graph/ui/ActionGraph'

type GraphExploreModalProps = {
  open: boolean
  onClose: () => void
  graph: Graph
  actions: ActionNode[]
  users: UserProfile[]
  highlightedPath: ActionNode[]
  selectedId?: string
  selectedReferenceUuid?: string
  showLegend: boolean
  background: GraphBackgroundPreferences
  focusRequest: number
  locateRequest: number
  detailsVisible: boolean
  readingKey: string
  readingPane: ReactNode
  onCreateAction: () => void
  onClearHighlight: () => void
  onSelectNode: (id: string) => void
  onSelectReference: (id: string) => void
}

/** 近全屏悬浮画布探索工作台：脱离底层列表滚动与封面束缚，关闭即精准回到原阅读位置。 */
export function GraphExploreModal({
  open,
  onClose,
  graph,
  actions,
  users,
  highlightedPath,
  selectedId,
  selectedReferenceUuid,
  showLegend,
  background,
  focusRequest,
  locateRequest,
  detailsVisible,
  readingKey,
  readingPane,
  onCreateAction,
  onClearHighlight,
  onSelectNode,
  onSelectReference,
}: GraphExploreModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-black/35 backdrop-blur-[2px]" />
        <Dialog.Content
          className="fixed inset-0 z-40 m-auto flex h-[min(780px,calc(100dvh-88px))] w-[min(1080px,calc(100vw-96px))] flex-col overflow-hidden rounded-xl border border-line bg-surface text-ink shadow-app outline-none max-[700px]:h-dvh max-[700px]:w-screen max-[700px]:rounded-none max-[700px]:border-0"
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-paper/95 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <GraphAvatar graph={graph} size="inline" />
              <Dialog.Title className="min-w-0 truncate text-sm font-semibold text-ink">{graph.title}</Dialog.Title>
              <Dialog.Description className="sr-only">探索行动图的节点关系与详情</Dialog.Description>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {actions.length === 0 && (
                <button className="header-action font-semibold" type="button" onClick={onCreateAction}>
                  <Plus size={16} />
                  创建新节点
                </button>
              )}
              <Dialog.Close asChild>
                <button type="button" className="icon-button" title="关闭探索（Esc）">
                  <X size={18} />
                </button>
              </Dialog.Close>
            </div>
          </header>
          <div className="min-h-0 flex-1">
            {!actions.length ? (
              <div className="grid h-full place-items-center p-6">
                <ListEmptyState />
              </div>
            ) : (
              <div
                className={`grid h-full min-h-0 outline-none ${detailsVisible ? 'grid-cols-[minmax(340px,42%)_minmax(0,1fr)] max-[900px]:grid-cols-1 max-[900px]:grid-rows-[42%_58%]' : 'grid-cols-1'}`}
                tabIndex={-1}
              >
                <ActionGraph
                  actions={actions}
                  highlightedPath={highlightedPath}
                  users={users}
                  selectedId={selectedId}
                  selectedReferenceUuid={selectedReferenceUuid}
                  showLegend={showLegend}
                  background={background}
                  active={open}
                  focusRequest={focusRequest}
                  locateRequest={locateRequest}
                  detailsVisible={detailsVisible}
                  onClearHighlight={onClearHighlight}
                  onSelect={onSelectNode}
                  onSelectReference={onSelectReference}
                />
                <ActionReadingPane
                  readingKey={readingKey}
                  focusRequest={focusRequest}
                  hidden={!detailsVisible}
                  active={open && detailsVisible}
                >
                  {readingPane}
                </ActionReadingPane>
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
