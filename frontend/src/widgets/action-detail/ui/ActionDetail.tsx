import { ArrowRight, ChevronDown, Ellipsis, MessageCircle, Pin, Trash2 } from 'lucide-react'
import { AlertDialog, DropdownMenu, Popover } from 'radix-ui'
import { useMemo, useState } from 'react'
import type { ActionDocumentMode, ActionNode } from '../../../entities/action/model/types'
import { getActionParentUuids } from '../../../entities/action/lib/graph'
import { getActionLevels } from '../../../entities/action/lib/levels'
import { getActionExpression } from '../../../entities/action/lib/expressions'
import { getNodeCode } from '../../../entities/action/lib/node-code'
import type { UserProfile } from '../../../entities/profile/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { Avatar } from '../../../shared/ui/Avatar'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { HelpPopover } from '../../../shared/ui/help/HelpPopover'
import { DetailPanelControls } from '../../../shared/ui/DetailPanelControls'
import { ToggleProfileHighlightButton } from '../../../features/profile-highlights/ui/ToggleProfileHighlightButton'
import { ExpressionStanceSection } from '../../../features/expression-stance/ui/ExpressionStanceSection'

/** 头部只显示承接和合入的直接来源；完整祖先背景留在形成过程展示。 */
function ActionSources({ node, actions, users, onSelect }: { node: ActionNode; actions: ActionNode[]; users: UserProfile[]; onSelect: (id: string) => void }) {
  const parents = getActionParentUuids(node).map((id) => actions.find((action) => action.uuid === id)).filter((action) => action !== undefined)
  const continuation = parents.find((parent) => parent.uuid === node.parentUuid)
  const merged = parents.filter((parent) => parent.uuid !== node.parentUuid)
  if (!parents.length) return null
  const sourceButton = (parent: ActionNode, relation: string) => <button key={parent.uuid} className="group inline-flex min-h-6 items-center gap-1 whitespace-nowrap rounded-sm border-0 bg-transparent p-0 text-xs" type="button" title={`行动 ${getNodeCode(parent)}`} onClick={() => onSelect(parent.uuid)}>
    <span className="text-muted group-hover:text-ink">{relation}</span>
    <span className="font-medium tabular-nums text-signal group-hover:underline">{getNodeCode(parent)}</span>
  </button>
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-l border-line pl-3">
      {continuation && sourceButton(continuation, '承接')}
      {merged.length === 1 && sourceButton(merged[0], '合入')}
      {merged.length > 1 && <Popover.Root key={node.uuid}>
        <Popover.Trigger type="button" className="group inline-flex min-h-6 items-center gap-1 whitespace-nowrap rounded-sm border-0 bg-transparent p-0 text-xs" title={`查看 ${merged.length} 个合入节点`}>
          <span className="text-muted group-hover:text-ink">合入</span>
          <span className="font-medium tabular-nums text-signal group-hover:underline">{merged.length} 个节点</span>
          <ChevronDown size={12} className="text-muted group-hover:text-signal" />
        </Popover.Trigger>
        <Popover.Portal><Popover.Content className="z-50 w-80 max-w-[calc(100vw-24px)] overflow-hidden rounded-lg border border-line bg-surface text-ink shadow-app" align="start" sideOffset={8} collisionPadding={12}>
          <div className="px-3 pb-1 pt-3 text-xs font-medium text-muted">合入节点 · {merged.length}</div>
          <div className="max-h-64 overflow-y-auto overscroll-contain p-1.5">
            {merged.map((parent) => {
              const authorName = users.find((user) => user.uuid === parent.authorUuid)?.name ?? parent.authorUuid
              return (
                <Popover.Close asChild key={parent.uuid}>
                  <button className="group block w-full rounded border-0 bg-transparent px-2 py-2 text-left hover:bg-soft focus-visible:outline-2 focus-visible:outline-signal" type="button" title={`查看合入节点 ${getNodeCode(parent)}`} onClick={() => onSelect(parent.uuid)}>
                    <span className="flex items-baseline gap-2 text-sm leading-5">
                      <span className="shrink-0 font-medium tabular-nums text-signal">{getNodeCode(parent)}</span>
                      <span className="min-w-0 truncate group-hover:text-signal">行动 {getNodeCode(parent)}</span>
                    </span>
                    <span className="mt-1 block truncate text-xs leading-5 text-muted">{authorName}</span>
                  </button>
                </Popover.Close>
              )
            })}
          </div>
        </Popover.Content></Popover.Portal>
      </Popover.Root>}
    </div>
  )
}

/** 当前节点阅读区：行动与表达两个平行文档 tab；表达随时可通过 AI 对话生成或修改。 */
export function ActionDetail({ node, actions, users, author, isHighlightTip, onHighlight, onHide, onLocate, recordMode, onModeChange, onOpenArchive, onContinue, onSelect, onEditAction, onEditExpression, onClearExpression, canDelete = false, onDelete, isAuthor = false }: {
  node: ActionNode
  actions: ActionNode[]
  users: UserProfile[]
  author?: UserProfile
  isHighlightTip: boolean
  onHighlight: () => void
  onHide: () => void
  onLocate: () => void
  recordMode: ActionDocumentMode
  onModeChange: (mode: ActionDocumentMode) => void
  onOpenArchive: () => void
  onContinue: () => void
  onSelect: (nodeUuid: string) => void
  onEditAction?: (node: ActionNode) => void
  onEditExpression: (node: ActionNode) => void
  onClearExpression?: () => void | Promise<void>
  canDelete?: boolean
  onDelete?: () => void
  isAuthor?: boolean
}) {
  const objectiveMarkdown = node.objectiveMarkdown ?? node.markdown
  const level = useMemo(() => getActionLevels(actions).get(node.uuid), [actions, node.uuid])
  const authorName = author?.name ?? node.authorUuid
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const publishedExpression = node.expressionMarkdown?.trim() ?? ''
  const hasExpression = Boolean(publishedExpression)
  const tabs: { key: ActionDocumentMode; label: string }[] = [
    { key: 'objective', label: '行动' },
    { key: 'expression', label: '表达' },
  ]
  const renderExpressionBody = () => {
    if (publishedExpression) {
      return (
        <>
          <MarkdownContent markdown={publishedExpression} showImageCaptions={false} />
          <ExpressionStanceSection nodeUuid={node.uuid} isAuthor={isAuthor} />
        </>
      )
    }
    if (!isAuthor) return <div className="flex min-h-40 items-center justify-center text-sm text-muted">暂无表达</div>
    return <div className="flex min-h-40 items-center justify-center text-sm text-muted">暂无表达，可随时通过 AI 整理生成。</div>
  }
  const menuItemClass = 'flex w-full cursor-default select-none items-center gap-2 rounded px-2.5 py-2 text-left text-sm text-ink outline-none data-[highlighted]:bg-soft data-[highlighted]:text-signal'
  const moreMenu = ({ showDelete = false, showClearExpression = false }: { showDelete?: boolean; showClearExpression?: boolean } = {}) => <DropdownMenu.Root>
    <DropdownMenu.Trigger asChild><button className="icon-button ml-auto" type="button" title="更多操作"><Ellipsis size={17} /></button></DropdownMenu.Trigger>
    <DropdownMenu.Portal><DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-44 rounded-md border border-line bg-surface p-1 shadow-app">
      <DropdownMenu.Item className={menuItemClass} onSelect={onOpenArchive}><MessageCircle size={15} />查看形成过程</DropdownMenu.Item>
      {showDelete && canDelete && onDelete && <><DropdownMenu.Separator className="my-1 h-px bg-line" /><DropdownMenu.Item className="flex w-full cursor-default select-none items-center gap-2 rounded px-2.5 py-2 text-left text-sm text-coral outline-none data-[highlighted]:bg-soft" onSelect={() => setDeleteOpen(true)}><Trash2 size={15} />删除节点</DropdownMenu.Item></>}
      {showClearExpression && isAuthor && hasExpression && onClearExpression && <><DropdownMenu.Separator className="my-1 h-px bg-line" /><DropdownMenu.Item className="flex w-full cursor-default select-none items-center gap-2 rounded px-2.5 py-2 text-left text-sm text-coral outline-none data-[highlighted]:bg-soft" onSelect={() => setClearOpen(true)}><Trash2 size={15} />清空表达</DropdownMenu.Item></>}
    </DropdownMenu.Content></DropdownMenu.Portal>
  </DropdownMenu.Root>
  const renderFooter = () => {
    if (recordMode === 'objective') {
      return <>
        <button className="primary-button" type="button" onClick={onContinue}><ArrowRight size={16} />接续行动</button>
        {isAuthor && onEditAction && <button className="quiet-button" type="button" onClick={() => onEditAction(node)}>修改行动</button>}
        {moreMenu({ showDelete: true })}
      </>
    }
    if (publishedExpression) {
      const canHighlight = isAuthor && (!node.expressionSupplement || node.expressionSupplement.authorUuid === node.authorUuid)
      return (
        <>
          {isAuthor && <button className="quiet-button" type="button" onClick={() => onEditExpression(node)}>修改表达</button>}
          {canHighlight && <ToggleProfileHighlightButton nodeUuid={node.uuid} />}
          {moreMenu({ showClearExpression: true })}
        </>
      )
    }
    if (!isAuthor) return moreMenu()
    return <>
      <button className="primary-button" type="button" onClick={() => onEditExpression(node)}>生成表达</button>
      {moreMenu()}
    </>
  }
  const effectiveExpression = getActionExpression(actions, node.uuid)
  const expressionTitle = effectiveExpression.sourceNode?.expressionTitle || node.expressionTitle

  return (
    <article>
      <header className="px-6 pb-4 pt-5">
        <div className="flex items-start justify-between gap-4 text-xs leading-5 text-muted">
          <div className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-2 whitespace-nowrap"><span className="text-[13px] font-medium tabular-nums text-ink">节点 {getNodeCode(node)}</span></span>
            <ActionSources node={node} actions={actions} users={users} onSelect={onSelect} />
            {level !== undefined && <span className="whitespace-nowrap">第 {level} 层</span>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" className={`icon-button ${isHighlightTip ? 'border-signal bg-signal-soft text-signal' : ''}`} title="高亮链路" onClick={onHighlight}><Pin size={16} /></button>
            <DetailPanelControls onHide={onHide} onLocate={onLocate} locateLabel="定位此节点" />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs leading-5 text-muted">
          <ProfilePreview profile={author} userUuid={node.authorUuid} className="inline-flex min-w-0 items-center gap-2 rounded-sm text-ink hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal" href={`#profile?userUuid=${encodeURIComponent(node.authorUuid)}&fromGraph=${encodeURIComponent(node.graphUuid)}&fromTab=explore`}><Avatar profile={author} label={authorName.slice(0, 1)} size="small" /><span className="max-w-[180px] truncate text-sm font-medium">{authorName}</span></ProfilePreview>
          <time dateTime={node.createdAt} title={formatFullPublicationTime(node.createdAt)}>{formatPublicationTime(node.createdAt)}</time>
        </div>
      </header>
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface/95 px-6 py-2 backdrop-blur-sm">
        <div className="flex items-center gap-5">{tabs.map((tab) => {
          const emptyExpressionTab = tab.key === 'expression' && !hasExpression
          const tabColorClass = recordMode === tab.key
            ? 'text-signal'
            : emptyExpressionTab
              ? 'text-muted/65 hover:text-signal'
              : 'text-muted hover:text-signal'
          return (
            <button
              key={tab.key}
              className={`inline-flex min-h-8 items-center gap-1 border-0 bg-transparent px-0 py-1 text-sm font-medium transition-colors ${tabColorClass}`}
              type="button"
              data-empty={emptyExpressionTab ? 'true' : undefined}
              onClick={() => onModeChange(tab.key)}
            >
              {tab.label}
              {emptyExpressionTab && <span className="text-[11px] font-normal text-muted/70">暂无</span>}
            </button>
          )
        })}</div>
        <HelpPopover name="node-documents" />
      </div>
      <div className="action-reading-document px-6 py-5">
        {recordMode === 'expression' && expressionTitle && <h2 className="mb-4 break-words text-xl font-semibold leading-[1.5] tracking-[-.02em] text-ink">{expressionTitle}</h2>}
        {recordMode === 'objective' ? <MarkdownContent markdown={objectiveMarkdown} images={node.images} showImageCaptions={false} /> : renderExpressionBody()}
      </div>
      <footer className="flex flex-wrap items-center gap-x-5 gap-y-3 px-6 pb-6 pt-1">{renderFooter()}</footer>
      <AlertDialog.Root open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px]" />
          <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[420px] max-w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line bg-surface p-6 text-ink shadow-app outline-none">
            <AlertDialog.Title className="text-base font-semibold">删除这个行动节点？</AlertDialog.Title>
            <AlertDialog.Description className="mt-3 break-words text-sm leading-[1.8] text-muted">将删除这个行动节点及其表达。该节点必须尚未被接续；删除后无法恢复。</AlertDialog.Description>
            <div className="mt-6 flex justify-end gap-2"><AlertDialog.Cancel asChild><button className="quiet-button" type="button">取消</button></AlertDialog.Cancel><AlertDialog.Action asChild><button className="primary-button !bg-coral !text-white" type="button" onClick={onDelete}>确认删除</button></AlertDialog.Action></div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
      <AlertDialog.Root open={clearOpen} onOpenChange={setClearOpen}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px]" />
          <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[420px] max-w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line bg-surface p-6 text-ink shadow-app outline-none">
            <AlertDialog.Title className="text-base font-semibold">清空这条表达？</AlertDialog.Title>
            <AlertDialog.Description className="mt-3 break-words text-sm leading-[1.8] text-muted">将清空本节点的表达、发出的引用及该表达下的表态与精选；行动记录、后续接续节点以及他人已保存的引用快照不受影响，之后可随时重新生成。</AlertDialog.Description>
            <div className="mt-6 flex justify-end gap-2"><AlertDialog.Cancel asChild><button className="quiet-button" type="button">取消</button></AlertDialog.Cancel><AlertDialog.Action asChild><button className="primary-button !bg-coral !text-white" type="button" onClick={() => { void onClearExpression?.() }}>确认清空</button></AlertDialog.Action></div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </article>
  )
}
