/** 工作区地址：区分创建行动、修改行动与修改表达，并可附带正在回应的问题标识。 */
export type ActionWorkspaceRoute = { graphUuid: string; problemUuid?: string } & (
  | { mode: 'action'; parentUuid?: string }
  | { mode: 'action-edit'; nodeUuid: string }
  | { mode: 'expression'; nodeUuid: string }
)

/** 从 URL 恢复编辑目标，使刷新和浏览器后退仍能找到同一工作区。 */
export function readActionWorkspaceRoute(params: URLSearchParams): ActionWorkspaceRoute | undefined {
  const graphUuid = params.get('graphUuid')
  if (!graphUuid) return undefined
  const problemUuid = params.get('problemUuid') || undefined
  const mode = params.get('mode')
  if (mode === 'expression' || mode === 'action-edit') {
    const nodeUuid = params.get('nodeUuid')
    return nodeUuid ? { graphUuid, mode, nodeUuid, problemUuid } : undefined
  }
  if (mode !== 'action') return undefined
  return { graphUuid, mode: 'action', parentUuid: params.get('parentUuid') || undefined, problemUuid }
}

/** 生成工作区地址；URL 只保存目标标识，私人对话和草稿正文不进入地址。 */
export function actionWorkspaceHash(target: ActionWorkspaceRoute): string {
  const params = new URLSearchParams({ graphUuid: target.graphUuid, mode: target.mode })
  if (target.mode === 'expression' || target.mode === 'action-edit') params.set('nodeUuid', target.nodeUuid)
  else if (target.parentUuid) params.set('parentUuid', target.parentUuid)
  if (target.problemUuid) params.set('problemUuid', target.problemUuid)
  return 'publish?' + params.toString()
}
