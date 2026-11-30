import { ArrowUpRight, GitMerge, Link2, MessageCircle } from 'lucide-react'
import type { ActionNode } from '../../../entities/action/model/types'
import type { ActionReference } from '../../../entities/action/lib/references'
import { getActionExpression } from '../../../entities/action/lib/expressions'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getNodeCode } from '../../../entities/action/lib/node-code'
import type { UserProfile } from '../../../entities/profile/model/types'
import { Avatar } from '../../../shared/ui/Avatar'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { HelpPopover } from '../../../shared/ui/help/HelpPopover'
import { DetailPanelControls } from '../../../shared/ui/DetailPanelControls'

type Props = {
  reference: ActionReference
  actions: ActionNode[]
  users: UserProfile[]
  onSelectNode: (id: string) => void
  onHide: () => void
  onViewExpressions?: () => void
}

const stanceLabels: Record<NonNullable<ActionReference['stance']>, string> = {
  adopt: '采纳这个行动',
  doubt: '对这个行动存疑',
  reject: '不采纳这个行动',
}

/** 选中箭头的详情：引用双方、表达快照、态度和观点。 */
export function ActionReferenceDetail({ reference, actions, users, onSelectNode, onHide, onViewExpressions }: Props) {
  const { source, target, incorporated, isCitation, stance, opinion, snapshot } = reference
  const userById = new Map(users.map((user) => [user.uuid, user]))

  return (
    <article>
      <header className="px-6 pb-2 pt-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1"><span className="text-xs text-muted">引用关系</span><HelpPopover name="reference-relationship" /></div>
          <div className="flex items-center gap-2"><span className="text-xs text-muted">节点 {getNodeCode(source)} → {getNodeCode(target)}</span>{onViewExpressions && <button className="text-button text-xs" type="button" onClick={onViewExpressions}><MessageCircle size={14}/>查看表达</button>}<DetailPanelControls onHide={onHide} /></div>
        </div>
        <h3 className="mt-2 flex items-center gap-2 text-xl font-semibold leading-[1.55] tracking-[-.02em]">
          {incorporated ? <GitMerge size={20} className="text-signal" /> : <Link2 size={20} className="text-signal" />}
          {isCitation ? '引用表达' : incorporated ? '引用行动背景' : '承接行动'}
        </h3>
      </header>

      <section className="px-6 py-4">
        <h4 className="text-sm font-medium">{isCitation ? '引用态度与观点' : '关系'}</h4>
        {!isCitation && <p className="mt-3 text-sm text-muted">这是一条行动接续边，没有引用态度。</p>}
        {isCitation && stance && <>
          <p className={`mt-3 text-sm ${stance === 'reject' ? 'text-coral' : stance === 'adopt' ? 'text-signal' : 'text-muted'}`}>{stanceLabels[stance]}</p>
          {opinion?.trim() && <p className="mt-2 whitespace-pre-wrap text-sm leading-[1.85] text-copy">观点：{opinion}</p>}
        </>}
      </section>

      <section className="px-6 py-4">
        <ReferenceNode label="被引用表达" node={source} actions={actions} author={userById.get(source.authorUuid)} onSelect={onSelectNode} />
        <div className="my-2 ml-4 h-5 border-l border-line" />
        <ReferenceNode label="引用方 Paper" node={target} actions={actions} author={userById.get(target.authorUuid)} onSelect={onSelectNode} />
      </section>

      <section className="action-reading-document px-6 py-4">
        <h4 className="text-sm font-medium">引用时的表达快照</h4>
        <p className="mt-3 whitespace-pre-wrap rounded-md bg-soft px-3 py-2 text-sm leading-[1.85] text-copy">{snapshot || '没有快照'}</p>
      </section>
    </article>
  )
}

function ReferenceNode({ label, node, actions, author, onSelect }: {
  label: string
  node: ActionNode
  actions: ActionNode[]
  author?: UserProfile
  onSelect: (id: string) => void
}) {
  const expression = getActionExpression(actions, node.uuid)
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3 text-xs text-muted">
        <span>{label}</span><span>节点 {getNodeCode(node)}</span>
      </div>
      <div className="flex w-full items-start gap-3 rounded-md bg-soft p-3">
        <ProfilePreview profile={author} userUuid={node.authorUuid} className="mt-0.5 inline-flex shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-signal"><Avatar profile={author} label={author?.name ?? node.authorUuid} size="small" /></ProfilePreview>
        <button className="group flex min-w-0 flex-1 items-start gap-3 rounded-sm border-0 bg-transparent p-0 text-left hover:text-signal" type="button" onClick={() => onSelect(node.uuid)}>
          <span className="min-w-0 flex-1"><span className="block truncate text-[11px] leading-4 text-muted">{author?.name ?? node.authorUuid} · {getNodeCode(node)}</span><strong className="mt-0.5 block truncate text-sm font-medium leading-[1.7] group-hover:text-signal">{node.expressionTitle || getMarkdownSummary(expression.markdown) || `行动 ${getNodeCode(node)}`}</strong><span className="mt-1 line-clamp-2 text-[11px] leading-4 text-muted">{getMarkdownSummary(node.objectiveMarkdown ?? node.markdown)}</span></span>
          <ArrowUpRight size={15} className="mt-1 shrink-0 text-muted group-hover:text-signal" />
        </button>
      </div>
    </div>
  )
}
