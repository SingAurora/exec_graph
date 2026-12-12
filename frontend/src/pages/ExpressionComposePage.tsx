import type { ExpressionView } from '../entities/expression/model/types'
import type { Graph } from '../entities/graph/model/types'
import { ExpressionComposer } from '../widgets/expression-composer/ui/ExpressionComposer'

type Props = {
  graph: Graph
  currentUserUuid: string
  expressionUuid?: string
  onBack: () => void
  onPublished: (expr: ExpressionView) => void
}

/** 独立「写观点 / 修改观点」页面壳层，编排返回与发布后的路由跳转。 */
export function ExpressionComposePage(props: Props) {
  return (
    <ExpressionComposer {...props} />
  )
}
