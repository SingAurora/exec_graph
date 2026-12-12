import { ChevronDown } from 'lucide-react'
import type { ActionNode } from '../../../entities/action/model/types'
import { getActionContextIds } from '../../../entities/action/lib/graph'
import { getNodeCode } from '../../../entities/action/lib/node-code'
import { getActionReferences } from '../../../entities/action/lib/references'
import type { ActionReference } from '../../../entities/action/lib/references'

const stanceLabels: Record<NonNullable<ActionReference['stance']>, string> = {
  adopt: '认可', doubt: '质疑', reject: '反对',
}

/** 展示引用背景、引用态度和已保存的指引；图关系不等同于当时完整的 AI 请求日志。 */
export function ArchiveBackground({ node, actions, onSelectSource }: { node: ActionNode; actions: ActionNode[]; onSelectSource: (id: string) => void }) {
  const graphActions = actions.filter((action) => action.graphUuid === node.graphUuid)
  const references = getActionReferences(graphActions).filter((reference) => reference.target.uuid === node.uuid)
  const historyIds = getActionContextIds(graphActions, node.uuid)
  const history = graphActions.filter((action) => action.uuid !== node.uuid && historyIds.has(action.uuid)).sort((a, b) => a.number - b.number)
  const continuation = references.find((reference) => !reference.incorporated)
  const merged = references.filter((reference) => reference.incorporated)

  return (
    <details className="group/background">
      <summary className="grid cursor-pointer list-none grid-cols-[80px_minmax(0,1fr)_16px] items-start gap-x-3 px-4 py-2.5 text-[13px] leading-6 transition-colors hover:text-signal [&::-webkit-details-marker]:hidden">
        <span className="text-muted">引用背景</span>
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
          {continuation && <span>承接 {getNodeCode(continuation.source)}</span>}
          {merged.length > 0 && <span>{merged.length === 1 ? `合入 ${getNodeCode(merged[0].source)}` : `合入 ${merged.length} 个节点`}</span>}
          <span className="text-muted">{history.length ? `历史 ${history.length} 个节点` : '无历史节点'}</span>
        </span>
        <ChevronDown size={15} className="mt-1 text-muted transition-transform group-open/background:rotate-180" />
      </summary>
      <div className="mx-4 border-t border-line pb-4">
        {!references.length && <p className="pt-4 text-sm text-muted">未引用其他节点</p>}
        <div className="divide-y divide-line">
          {references.map((reference) => <section className="py-4" key={reference.uuid}>
            <div className="flex items-baseline gap-2 text-sm">
              <span className="shrink-0 text-xs text-muted">{reference.isCitation ? '引用' : reference.incorporated ? '合入' : '承接'}</span>
              <button className="border-0 bg-transparent p-0 text-left text-sm text-signal hover:underline" type="button" onClick={() => onSelectSource(reference.source.uuid)} title={`查看被引用观点 ${getNodeCode(reference.source)}的形成过程`}>{getNodeCode(reference.source)}</button>
            </div>
            <p className={`mt-2 text-xs ${reference.stance === 'reject' ? 'text-coral' : 'text-muted'}`}>{reference.isCitation && reference.stance ? `引用 · ${stanceLabels[reference.stance]}` : '行动接续'}</p>
            {reference.opinion?.trim() && <p className="mt-1 text-xs leading-6 text-muted">引用理由：{reference.opinion}</p>}
            {reference.snapshot.trim() && <p className="mt-2 line-clamp-3 whitespace-pre-wrap rounded-md bg-surface/70 px-3 py-2 text-xs leading-6 text-muted">{reference.snapshot}</p>}
          </section>)}
        </div>
        {history.length > 0 && <details className="mt-1">
          <summary className="cursor-pointer text-xs leading-6 text-muted hover:text-signal">查看历史节点（{history.length}）</summary>
          <div className="mt-2 grid max-h-60 gap-2 overflow-y-auto overscroll-contain rounded-md bg-surface/70 p-3">
            {history.map((source) => <button className="border-0 bg-transparent p-0 text-left text-xs leading-6 text-muted hover:text-signal" type="button" key={source.uuid} onClick={() => onSelectSource(source.uuid)}>{getNodeCode(source)}</button>)}
          </div>
        </details>}
        {node.contextSnapshot?.guide && <details className="mt-3">
          <summary className="cursor-pointer text-xs leading-6 text-muted hover:text-signal">记录时的 AI 指引</summary>
          <p className="mt-2 whitespace-pre-wrap border-l-2 border-line pl-3 text-sm leading-[1.85] text-copy">{node.contextSnapshot.guide}</p>
        </details>}
      </div>
    </details>
  )
}
