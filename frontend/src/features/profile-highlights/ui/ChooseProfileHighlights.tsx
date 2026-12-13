import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useRef, useState, type RefObject } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../../auth/model/auth-store'
import type { ProfileHighlights } from '../../../entities/profile/model/types'
import { profileHighlightLimit } from '../../../entities/profile/model/highlights'
import type { ProfileHighlightEntry } from '../../../entities/profile/lib/profile-highlights'
import type { Graph } from '../../../entities/graph/model/types'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { setProfileHighlights } from '../api/commands'
import { syncProfileHighlightsCache } from '../lib/sync'
import { HighlightCandidates } from './HighlightCandidates'

/** 精选表达的集中管理弹窗；添加、移出和排序只在保存后统一生效并同步主页缓存。 */
export function ChooseProfileHighlights({ userUuid, highlights, initialEntries, graphs, returnFocusRef, onClose }: {
  userUuid: string
  highlights?: ProfileHighlights
  initialEntries: ProfileHighlightEntry[]
  graphs: Graph[]
  returnFocusRef: RefObject<HTMLElement | null>
  onClose: () => void
}) {
  const [knownEntries, setKnownEntries] = useState(() => new Map(initialEntries.map((entry) => [entry.node.uuid, entry])))
  const [knownGraphs, setKnownGraphs] = useState(() => new Map(graphs.map((graph) => [graph.uuid, graph])))
  const [initialOrder] = useState<string[]>(() => {
    const initialIds = initialEntries.map((entry) => entry.node.uuid)
    if (initialIds.length > 0) return [...new Set(initialIds)].slice(0, profileHighlightLimit)
    return [...new Set(highlights?.expressionNodeUuids ?? [])].filter((id) => knownEntries.has(id)).slice(0, profileHighlightLimit)
  })
  const [draft, setDraft] = useState<string[]>(initialOrder)
  const [adding, setAdding] = useState(false)
  const addRef = useRef<HTMLButtonElement>(null)
  const scrollRef = useRef<HTMLElement>(null)
  const isDirty = draft.length !== initialOrder.length || draft.some((id, idx) => id !== initialOrder[idx])
  const selected = draft.flatMap((id) => {
    const entry = knownEntries.get(id)
    return entry ? [entry] : []
  })
  const currentUser = useAuthStore((state) => state.user)
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: async () => {
      if (!currentUser || currentUser.uuid !== userUuid) throw new Error('当前账户已变化，请重新打开主页')
      return setProfileHighlights({ expressionNodeUuids: draft, expectedVersion: currentUser.version }, {})
    },
    onSuccess(user) {
      syncProfileHighlightsCache(queryClient, user)
      onClose()
    },
    onError() {
      // 保留本次选择；账户变化后重新打开主页，不能用旧版本静默覆盖资料。
    },
  })
  const move = (id: string, offset: number) => setDraft((current) => {
    const index = current.indexOf(id)
    const target = index + offset
    if (index < 0 || target < 0 || target >= current.length) return current
    const next = [...current]
    const moved = next[index]
    next[index] = next[target]
    next[target] = moved
    return next
  })
  const describe = ({ node, markdown }: ProfileHighlightEntry, graph?: Graph, keyword = '') => {
    const resolvedGraph = graph ?? knownGraphs.get(node.graphUuid)
    const title = node.expressionTitle?.trim()
    return (
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted">
          <HighlightedText text={resolvedGraph?.title ?? '引文图'} query={keyword} />
          <time className="tabular-nums" dateTime={node.createdAt} title={formatFullPublicationTime(node.createdAt)}>{formatPublicationTime(node.createdAt)}</time>
        </div>
        {title && (
          <p className="mt-1 break-words text-sm font-medium leading-6">
            <HighlightedText text={title} query={keyword} />
          </p>
        )}
        <p className="mt-1 line-clamp-2 break-words text-sm leading-6 text-copy">
          <HighlightedText text={getSearchExcerpt(getMarkdownSummary(markdown), keyword)} query={keyword} />
        </p>
      </div>
    )
  }

  return (
    <Dialog open title="编辑精选观点" description="最多选择 5 条最能代表你想法的观点。添加、移出和排序在保存后生效。" className="w-[min(calc(100%-32px),640px)] rounded-lg p-6" returnFocusRef={returnFocusRef} onOpenChange={(open) => { if (!open && !save.isPending) onClose() }}>
      <div className="mt-5">
        <fieldset disabled={save.isPending} className="contents">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3"><span className="text-xs tabular-nums text-muted">已选 {draft.length} / {profileHighlightLimit}</span>
            <button ref={addRef} type="button" className="text-button text-sm" onClick={() => { scrollRef.current?.scrollTo({ top: 0 }); setAdding((current) => !current) }}>{adding ? <ArrowLeft size={15} /> : <Plus size={15} />}{adding ? '返回已选' : '添加观点'}</button>
          </div>
          {draft.length >= profileHighlightLimit && <p className="mb-2 text-xs text-muted">已选满 5 个，可先移出再添加</p>}
          <section ref={scrollRef} hidden={adding} className="max-h-[50dvh] overflow-x-hidden overflow-y-auto overscroll-contain thin-scroll pr-4 [scrollbar-gutter:stable]">
            <h3 className="text-sm font-semibold">精选观点</h3>
            {!selected.length && <p className="py-5 text-sm text-muted">尚未挑选精选观点</p>}
            <ol className="divide-y divide-line">{selected.map((entry, index) => <li key={entry.node.uuid} className="py-3">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex shrink-0 items-center justify-center rounded-full bg-signal-soft px-2 py-0.5 text-[11px] font-bold leading-4 tabular-nums text-signal">
                  {String(index + 1).padStart(2, '0')}
                </span>
                {describe(entry)}
              </div>
              <div className="mt-2 flex justify-end gap-1">
                <button type="button" className="icon-button" title="上移" disabled={index === 0} onClick={() => move(entry.node.uuid, -1)}><ArrowUp size={16} /></button>
                <button type="button" className="icon-button" title="下移" disabled={index === selected.length - 1} onClick={() => move(entry.node.uuid, 1)}><ArrowDown size={16} /></button>
                <button type="button" className="icon-button hover:text-coral" title="移出精选" onClick={() => { setDraft((current) => current.filter((id) => id !== entry.node.uuid)); addRef.current?.focus() }}><Trash2 size={16} /></button>
              </div>
            </li>)}</ol>
          </section>
          <HighlightCandidates
            userUuid={userUuid}
            active={adding}
            selectedIds={draft}
            full={draft.length >= profileHighlightLimit}
            renderEntry={describe}
            onAdd={(entry, graph) => {
              setKnownEntries((current) => {
                const next = new Map(current)
                next.set(entry.node.uuid, entry)
                return next
              })
              if (graph) {
                setKnownGraphs((current) => {
                  if (current.has(graph.uuid)) return current
                  const next = new Map(current)
                  next.set(graph.uuid, graph)
                  return next
                })
              }
              setDraft((current) => current.length < profileHighlightLimit && !current.includes(entry.node.uuid) ? [...current, entry.node.uuid] : current)
              addRef.current?.focus()
            }}
          />
          <div className="mt-5 flex justify-end gap-2"><button type="button" className="quiet-button" onClick={onClose}>取消</button><button type="button" className="primary-button" disabled={!isDirty || !currentUser || currentUser.uuid !== userUuid || save.isPending} onClick={() => { if (isDirty && !save.isPending && currentUser?.uuid === userUuid) save.mutate() }}>{save.isPending ? '保存中…' : '保存精选'}</button></div>
        </fieldset>
        {save.error && <p className="mt-3 text-xs text-coral">{save.error.message}</p>}
      </div>
    </Dialog>
  )
}
