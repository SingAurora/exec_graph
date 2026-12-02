import { CitationStanceFilter } from '../../../entities/action/ui/CitationStanceFilter'
import type { ProfileSearchCriteria, ProfileSearchScope } from '../model/types'
import { SearchInput } from '../../../shared/ui/SearchInput'

type Props = {
  scope: ProfileSearchScope
  criteria: ProfileSearchCriteria
  onChange: (criteria: ProfileSearchCriteria) => void
  onSubmit: () => void
  onReset: () => void
}
const labels: Record<ProfileSearchScope, string> = { expressions: '表达', citations: '引用', actions: '行动', graphs: '图' }
const placeholders: Record<ProfileSearchScope, string> = {
  expressions: '搜索表达标题或正文',
  citations: '搜索引用观点、源表达标题或内容',
  actions: '搜索行动正文或节点编号',
  graphs: '搜索图名称或简介',
}

/** Profile-specific search controls. */
export function ProfileSearchForm({ scope, criteria, onChange, onSubmit, onReset }: Props) {
  const hasCriteria = Boolean(criteria.keyword.trim() || (scope === 'citations' && criteria.stance))
  return (
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); if (hasCriteria) onSubmit() }}>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1"><SearchInput label={labels[scope]} placeholder={placeholders[scope]} value={criteria.keyword} size="wide" onChange={(keyword) => onChange({ ...criteria, keyword })} /></div>
        <button className="primary-button" type="submit" disabled={!hasCriteria}>搜索</button>
        <button className="quiet-button" type="button" onClick={onReset}>重置</button>
      </div>
      {scope === 'citations' && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted">态度</span>
          <CitationStanceFilter value={criteria.stance ?? ''} onChange={(stance) => onChange({ ...criteria, stance: stance || undefined })} />
        </div>
      )}
    </form>
  )
}
