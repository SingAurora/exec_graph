/** 节点对外的稳定展示标识；旧数据缺失时回退到编号。 */
export function getNodeCode(node: { code?: string; number: number }): string {
  return node.code || String(node.number)
}
