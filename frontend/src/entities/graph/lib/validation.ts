import { GRAPH_DESCRIPTION_LIMIT, GRAPH_TITLE_LIMIT } from '../model/limits'

/** 图标题去掉首尾空白后不能为空，长度按 Unicode 码点计数。 */
export function validateGraphTitle(value: string): string | undefined {
  const title = value.trim()
  if (!title) return '请输入图标题'
  if ([...title].length > GRAPH_TITLE_LIMIT) return `图标题最多 ${GRAPH_TITLE_LIMIT} 个字符`
}

/** 图简介可选，长度按 Unicode 码点计数。 */
export function validateGraphDescription(value: string): string | undefined {
  if ([...value.trim()].length > GRAPH_DESCRIPTION_LIMIT) return `图简介最多 ${GRAPH_DESCRIPTION_LIMIT} 个字符`
}
