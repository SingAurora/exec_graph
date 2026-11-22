import { ArrowUpRight, GitMerge, Link2, MessageCircle } from 'lucide-react'
import type { ActionNode } from '../../../entities/action/model/types'
import type { ActionReference } from '../../../entities/action/lib/references'
import { getAgreementThread } from '../../../entities/action/lib/agreement-thread'
import { getActionExpression } from '../../../entities/action/lib/expressions'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getActionLevels } from '../../../entities/action/lib/levels'
import { getActionAgreementOrigin } from '../../../entities/action/lib/agreements'
import { AgreementContent } from '../../../entities/action/ui/AgreementContent'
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

const agreementLabels: Record<ActionReference['agreementStatus'], string> = {
  unrestricted: '来源未设置约定',
  satisfied: '满足来源约定',
  exception: '不满足来源约定',
  unreviewed: '尚未记录约定核对结果',
}

/** 选中箭头的详情：展示引用双方、来源有效约定、核对状态和不满足原因，不设审批流程。 */
export function ActionReferenceDetail({ reference, actions, users, onSelectNode, onHide, onViewExpressions }: Props) {
  const { source, target, incorporated, agreementStatus } = reference
  const levels = getActionLevels(actions)
  const userById = new Map(users.map((user) => [user.uuid, user]))
  const thread = getAgreementThread(actions, target.uuid)
  const exception = agreementStatus === 'exception'

  return (
    <article>
      <header className="px-6 pb-2 pt-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1"><span className="text-xs text-muted">引用关系</span><HelpPopover title="引用关系">
            <p>实线表示同一作者的引用，虚线表示不同作者的引用。承接延续当前路线，合入将另一来源纳入行动背景。</p>
            <p>来源约定适用于这条引用。满足约定时，连线上显示 ✓；不满足时仍可引用并记录原因。</p>
            <p>未记录约定核对结果时，不能据此判断是否满足约定。</p>
            <p>行动回复串按行动承接关系展开，包含承接与合入分支。这里只列索引，具体行动和表达请点击节点查看。</p>
          </HelpPopover></div>
          <div className="flex items-center gap-2"><span className="text-xs text-muted">节点 #{source.number} → #{target.number}</span>{onViewExpressions && <button className="text-button text-xs" type="button" onClick={onViewExpressions}><MessageCircle size={14}/>查看表达</button>}<DetailPanelControls onHide={onHide} /></div>
        </div>
        <h3 className="mt-2 flex items-center gap-2 text-xl font-semibold leading-[1.55] tracking-[-.02em]">
          {incorporated ? <GitMerge size={20} className="text-signal" /> : <Link2 size={20} className="text-signal" />}
          {incorporated ? '合入表达背景' : '承接表达'}
        </h3>
      </header>

      {reference.sameAuthor
        ? <section className="px-6 py-4">
          <h4 className="text-sm font-medium">约定核对</h4>
          <p className="mt-3 text-sm text-muted">自己引用自己，不产生约定关系</p>
        </section>
        : <section className="px-6 py-4">
          <h4 className="text-sm font-medium">约定核对</h4>
          <p className={`mt-3 text-sm ${exception ? 'text-coral' : agreementStatus === 'satisfied' ? 'text-signal' : 'text-muted'}`}>
            {agreementLabels[agreementStatus]}
          </p>
          {exception && <>
            <h5 className="mt-4 text-xs font-semibold text-muted">不符合原因</h5>
            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-[1.85] text-copy">{reference.exceptionReason?.trim() || '尚未填写不符合原因。'}</p>
          </>}
        </section>}

      {!reference.sameAuthor && <>
      <section className="px-6 py-4">
        <ReferenceNode label="来源表达" node={source} actions={actions} author={userById.get(source.authorUuid)} level={levels.get(source.uuid)} onSelect={onSelectNode} />
        <div className="my-2 ml-4 h-5 border-l border-line" />
        <ReferenceNode label="回应表达" node={target} actions={actions} author={userById.get(target.authorUuid)} level={levels.get(target.uuid)} onSelect={onSelectNode} />
      </section>

      {!reference.sameAuthor && <section className="action-reading-document px-6 py-4">
        <h4 className="text-sm font-medium">来源约定</h4>
        <div className="mt-3">
          <AgreementContent agreement={reference.agreement} origin={getActionAgreementOrigin(actions, source.uuid)} onSelectSource={onSelectNode} />
        </div>
      </section>}

      {agreementStatus !== 'exception' && <section className="px-6 pb-6 pt-4">
        <h4 className="text-sm font-medium">行动回复串</h4>
        <p className="mt-2 text-xs leading-5 text-muted">共 {thread.length} 个节点，从话题起点展开</p>
        <div className="mt-3 grid gap-1">
          {thread.map(({ node, depth }) => (
            <button key={node.uuid} className={`group flex w-full min-w-0 items-start gap-2 rounded-md border-0 bg-transparent px-2 py-2 text-left transition hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${node.uuid === target.uuid ? 'bg-soft' : ''}`}
              type="button" onClick={() => onSelectNode(node.uuid)}>
              <Avatar profile={userById.get(node.authorUuid)} label={userById.get(node.authorUuid)?.name ?? node.authorUuid} size="small" />
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-baseline gap-2">
                  <strong className="shrink-0 text-xs font-medium text-ink group-hover:text-signal">{userById.get(node.authorUuid)?.name ?? node.authorUuid}</strong>
                  <span className="truncate text-[11px] text-muted">#{node.number} · {depth === 0 ? '话题起点' : `回复 #${actions.find((item) => item.uuid === node.parentUuid)?.number ?? '—'}`}</span>
                </span>
                <span className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted">{threadExpression(actions, node).summary}</span>
              </span>
            </button>
          ))}
        </div>
      </section>}
      </>}
    </article>
  )
}

function threadExpression(actions: ActionNode[], node: ActionNode) {
  const expression = getActionExpression(actions, node.uuid)
  const sourceTitle = expression.sourceNode?.expressionTitle?.trim()
  const title = sourceTitle || node.expressionTitle?.trim() || getMarkdownSummary(expression.markdown)
  return { title: title || `表达 #${node.number}`, summary: getMarkdownSummary(expression.markdown) || '暂无表达' }
}

function ReferenceNode({ label, node, actions, author, level, onSelect }: {
  label: string
  node: ActionNode
  actions: ActionNode[]
  author?: UserProfile
  level?: number
  onSelect: (id: string) => void
}) {
  const expression = threadExpression(actions, node)
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3 text-xs text-muted">
        <span>{label}</span><span>第 {level} 层 · 节点 #{node.number}</span>
      </div>
      <div className="flex w-full items-start gap-3 rounded-md bg-soft p-3">
        <ProfilePreview profile={author} userUuid={node.authorUuid} className="mt-0.5 inline-flex shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-signal"><Avatar profile={author} label={author?.name ?? node.authorUuid} size="small" /></ProfilePreview>
        <button className="group flex min-w-0 flex-1 items-start gap-3 rounded-sm border-0 bg-transparent p-0 text-left hover:text-signal" type="button" onClick={() => onSelect(node.uuid)}>
          <span className="min-w-0 flex-1"><span className="block truncate text-[11px] leading-4 text-muted">{author?.name ?? node.authorUuid} · #{node.number}</span><strong className="mt-0.5 block truncate text-sm font-medium leading-[1.7] group-hover:text-signal">{expression.title}</strong><span className="mt-1 line-clamp-2 text-[11px] leading-4 text-muted">{expression.summary}</span></span>
          <ArrowUpRight size={15} className="mt-1 shrink-0 text-muted group-hover:text-signal" />
        </button>
      </div>
    </div>
  )
}
