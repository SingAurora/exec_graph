import type { CitationStance } from '../../../entities/action/model/types'

/** Searchable document categories on a person's homepage. */
export type ProfileSearchScope = 'expressions' | 'citations' | 'actions' | 'graphs'

/** Keyword and optional stance filter for one profile search. */
export type ProfileSearchCriteria = {
  keyword: string
  stance?: CitationStance
}
