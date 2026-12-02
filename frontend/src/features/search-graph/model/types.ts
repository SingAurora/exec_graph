import type { CitationStance } from '../../../entities/action/model/types'

/** Independently searchable content categories within one graph. */
export type GraphSearchScope = 'expressions' | 'citations' | 'actions' | 'users'

/** Draft or submitted conditions; each category uses only its relevant filter fields. */
export type GraphSearchCriteria = {
  keyword: string
  authorUuid?: string
  stance?: CitationStance
}
