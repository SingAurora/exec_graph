const MAX_SEARCH_TERMS = 8

/** 按空白拆分为去重后的字面搜索词（保留首个大小写形式，上限 8 个）。 */
export function splitSearchTerms(query: string): string[] {
  const raw = query.trim().split(/\s+/).filter(Boolean)
  if (!raw.length) return []
  const seen = new Set<string>()
  const terms: string[] = []
  for (const part of raw) {
    const lower = part.toLocaleLowerCase()
    if (seen.has(lower)) continue
    seen.add(lower)
    terms.push(part)
    if (terms.length >= MAX_SEARCH_TERMS) break
  }
  return terms
}

/** Locates literal, case-insensitive keywords without interpreting them as a pattern. */
export function findSearchMatch(text: string, query: string, fromIndex = 0): number {
  const keyword = query.trim().toLocaleLowerCase()
  return keyword ? text.toLocaleLowerCase().indexOf(keyword, fromIndex) : -1
}

/** 在文本中定位任意搜索词最早出现的位置，用于摘要截取。 */
export function findFirstTermMatch(text: string, query: string): number {
  const terms = splitSearchTerms(query)
  if (!terms.length) return -1
  let earliest = -1
  for (const term of terms) {
    const index = findSearchMatch(text, term)
    if (index !== -1 && (earliest === -1 || index < earliest)) earliest = index
  }
  return earliest
}

/** 要求所有关键词都在候选字段中至少命中一处（跨字段 AND）。 */
export function matchesSearchFields(fields: string[], query: string): boolean {
  const terms = splitSearchTerms(query)
  if (!terms.length) return true
  return terms.every((term) => fields.some((field) => findSearchMatch(field, term) !== -1))
}

/** 计算匹配优先级：主字段命中为 0，仅次要字段命中为 1，未命中为 -1。 */
export function rankSearchFields(primaryFields: string[], secondaryFields: string[], query: string): number {
  const terms = splitSearchTerms(query)
  if (!terms.length) return 0
  if (!matchesSearchFields([...primaryFields, ...secondaryFields], query)) return -1
  const hasPrimaryHit = terms.some((term) => primaryFields.some((field) => findSearchMatch(field, term) !== -1))
  return hasPrimaryHit ? 0 : 1
}

/** Starts the summary near its first match while leaving the full text available for line clamping. */
export function getSearchExcerpt(text: string, query: string): string {
  const match = findFirstTermMatch(text, query)
  const start = Math.max(0, match - 30)
  return start ? `…${text.slice(start)}` : text
}
