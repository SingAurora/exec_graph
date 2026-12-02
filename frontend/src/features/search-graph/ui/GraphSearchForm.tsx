import { Search, X } from 'lucide-react'
import { CitationStanceFilter } from '../../../entities/action/ui/CitationStanceFilter'
import type { UserProfile } from '../../../entities/profile/model/types'
import { SearchSelect } from '../../../shared/ui/select/SearchSelect'
import type { GraphSearchCriteria, GraphSearchScope } from '../model/types'

type Props = {
  scope: GraphSearchScope
  criteria: GraphSearchCriteria
  users: UserProfile[]
  onChange: (criteria: GraphSearchCriteria) => void
  onSubmit: () => void
  onReset: () => void
}

const labels: Record<GraphSearchScope, string> = { expressions: '表达', citations: '引用', actions: '行动', users: '用户' }
const placeholders: Record<GraphSearchScope, string> = {
  expressions: '搜索表达标题或正文',
  citations: '搜索引用观点、源表达标题或内容',
  actions: '搜索行动正文或节点编号',
  users: '搜索本图参与用户的昵称',
}

/** Renders category-specific criteria without sharing drafts or submitting on filter changes. */
export function GraphSearchForm({ scope, criteria, users, onChange, onSubmit, onReset }: Props) {
  const options = [{ value: '', label: '全部' }, ...users.map((user) => ({ value: user.uuid, label: user.name }))]
  const filters = scope === 'users' ? [] : [{ field: 'authorUuid' as const, label: scope === 'citations' ? '引述者' : '作者' }]
  const hasCriteria = Boolean(criteria.keyword.trim() || filters.some(({ field }) => criteria[field]) || (scope === 'citations' && criteria.stance))
  return (
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); if (hasCriteria) onSubmit() }}>
      <div className="flex gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-line bg-surface px-3 focus-within:border-signal">
          <Search className="shrink-0 text-muted" size={16} />
          <input className="h-10 min-w-0 flex-1 border-0 bg-transparent text-sm text-ink outline-none focus-visible:outline-none [&::-webkit-search-cancel-button]:appearance-none" type="search" title={`搜索${labels[scope]}`} placeholder={placeholders[scope]} value={criteria.keyword} onChange={(event) => onChange({ ...criteria, keyword: event.target.value })} />
          {criteria.keyword && <button className="inline-grid size-6 shrink-0 place-items-center rounded text-muted hover:bg-soft hover:text-ink" type="button" onClick={() => onChange({ ...criteria, keyword: '' })} title="清空关键词"><X size={14} /></button>}
        </label>
        <button className="primary-button" type="submit" disabled={!hasCriteria}>搜索</button>
        <button className="quiet-button" type="button" onClick={onReset}>重置</button>
      </div>
      {(filters.length > 0 || scope === 'citations') && <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {scope === 'citations' && <div className="flex items-center gap-2"><span className="text-xs text-muted">态度</span><CitationStanceFilter value={criteria.stance ?? ''} onChange={(stance) => onChange({ ...criteria, stance: stance || undefined })} /></div>}
        {filters.map(({ field, label }) => <div key={field} className="flex items-center gap-2"><span className="text-xs text-muted">{label}</span>
          <SearchSelect label={label} value={criteria[field] ?? ''}
            options={options}
            onValueChange={(value) => onChange({ ...criteria, [field]: value || undefined })} />
        </div>)}
      </div>}
    </form>
  )
}
