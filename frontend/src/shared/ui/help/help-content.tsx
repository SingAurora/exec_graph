import type { ReactNode } from 'react'

/** 所有问号帮助的标题和内容集中在这里，便于统一调整文案。 */
export type HelpContext = { hasParent?: boolean }
export type HelpEntry = { title: string; content: ReactNode | ((context: HelpContext) => ReactNode) }

export const HELP_CONTENT = {
  'graph-description': {
    title: '图简介',
    content: <><p>支持 Markdown 加粗、列表、表情和图片。普通链接只显示文字，不能点击。</p><p>最多 512 字，包含 Markdown 标记和图片地址；首尾空白不计入。</p></>,
  },
  'profile-biography': {
    title: '个人简介',
    content: <><p>支持 Markdown 加粗、列表、表情和图片。站内、网页和邮箱链接都只显示文字。</p><p>最多 512 字，包含 Markdown 标记和图片地址；首尾空白不计入。</p></>,
  },
  'graph-appearance': {
    title: '节点图外观',
    content: <p>背景和图例只影响你自己的浏览界面，修改后立即生效，并保存在当前浏览器。</p>,
  },
  'graph-directions': {
    title: '图提示词',
    content: <><p>默认提示词分别规定行动如何说明、表达如何解释行动与引用行动的关系。</p><p>有编辑权限的人可以修改并保存；留空时使用平台默认提示词，保存后立即用于本图后续生成。</p></>,
  },
  'overlay-demo': {
    title: '气泡浮层示例',
    content: <><p>产品里的问号帮助都用同一个组件，可以放多段文字或操作控件。</p><p>点击外部、关闭按钮或按 Esc 收起。</p></>,
  },
  'node-documents': {
    title: '行动与表达',
    content: <><p>两个文档属于同一个节点：行动是事实，表达是你想让人看到的兴趣和态度。</p><p>表达的草稿由作者确认发布；发布后节点才能被接续。</p></>,
  },
  'archive-formation': {
    title: '形成过程',
    content: <><p>行动和表达来自同一条连续 AI 对话；修改表达会继续这条对话，不另拆一份聊天记录。</p><p>表达可以首次填写、修改、继承或清空，继承内容会标明来源节点。引用背景只说明已知关系，不代表 AI 每次请求的完整输入。</p></>,
  },
  'reference-relationship': {
    title: '引用关系',
    content: <><p>实线是同一作者的接续，虚线是跨作者引用。承接延续当前路线，合入把另一来源纳入行动背景。</p><p>箭头按引用态度区分采纳、存疑和不采纳。</p><p>下方表达回复串从话题起点展开，只列节点索引，具体表达点击节点查看。</p></>,
  },
  'action-workspace': {
    title: '行动',
    content: ({ hasParent } = {}) => <><p>这里记录本次实际行动。AI 会按行动提示词整理，删除或改写它认为不符合行动说明要求的内容；你可以在对话里解释，最终由你确认发布。</p><p>{hasParent ? '新节点默认沿用承接节点的表达。' : '首次行动暂时没有可继承的表达。'}引用其他 Action 时可以选择采纳、存疑或不采纳。</p></>,
  },
  'expression-workspace': {
    title: '表达的背景',
    content: <><p>对话会带入整条支链的行动事实和有效表达，其他分支不作为已知事实。</p><p>这里只改当前表达，行动保持原样。表达写这串行动和引用表达的关系，保留推理过程，不写成最终结论或攻略；要清空表达，可以在对话中说明。想要默认稿时直接说“给我一个默认效果的表达”。</p></>,
  },
  'expression-comments': {
    title: '评论',
    content: <><p>评论区用于围绕这条表达快速交流，不参与行动引用，也不会进入 AI 上下文。</p><p>评论挂在表达来源节点下，继承同一表达的节点共享评论；最多一层回复，评论最多 500 字。</p></>,
  },
  'graph-relationship': {
    title: '节点关系',
    content: <><p>圆圈里的数字是节点编号；“深度”是结构层级，起点为 1，后续节点取直接来源的最高深度加 1。</p><p>实线是同一作者的接续，虚线是跨作者引用；连线标记表示采纳、存疑或不采纳。</p><p>绿色路径是当前高亮链路，蓝灰节点是合入背景；外圈表示当前选择。节点详情右上角可以高亮、定位或隐藏详情。</p><p>拖动空白处平移，滚轮或触控板缩放；“重新铺满”把图和详情对齐当前窗口。</p></>,
  },
} satisfies Record<string, HelpEntry>

export type HelpKey = keyof typeof HELP_CONTENT
