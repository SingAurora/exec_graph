/** Searchable document categories on a person's homepage. */
export type ProfileSearchScope = 'expressions' | 'actions' | 'graphs'

/** Keyword criteria for one profile search. */
export type ProfileSearchCriteria = {
  keyword: string
}
