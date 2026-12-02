import { findSearchMatch, splitSearchTerms } from '../lib/search'

/** Highlights literal matches using the current theme, without injecting markup. */
export function HighlightedText({ text, query = '' }: { text: string; query?: string }) {
  const terms = splitSearchTerms(query)
  if (!terms.length) return text
  const parts = []
  let start = 0
  while (start < text.length) {
    let bestIndex = -1
    let bestLength = 0
    for (const term of terms) {
      const idx = findSearchMatch(text, term, start)
      if (idx !== -1 && (bestIndex === -1 || idx < bestIndex || (idx === bestIndex && term.length > bestLength))) {
        bestIndex = idx
        bestLength = term.length
      }
    }
    if (bestIndex === -1 || bestLength === 0) break
    if (bestIndex > start) parts.push(text.slice(start, bestIndex))
    parts.push(<mark key={bestIndex} className="rounded-sm bg-signal-soft text-signal">{text.slice(bestIndex, bestIndex + bestLength)}</mark>)
    start = bestIndex + bestLength
  }
  if (start < text.length) parts.push(text.slice(start))
  return (
    <>{parts}</>
  )
}
