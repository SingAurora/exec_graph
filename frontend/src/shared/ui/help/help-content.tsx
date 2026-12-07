import type { ReactNode } from 'react'

/** 所有问号帮助的标题和内容集中在这里，便于统一调整文案。 */
export type HelpEntry = { title: string; content: ReactNode }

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
    content: <><p>默认提示词分别规定行动如何说明、表达如何解释行动与引用行动的关系。</p><p>有编辑权限的人可以修改并保存；留空或恢复默认时使用平台默认提示词，保存后立即用于本图后续生成。</p></>,
  },
  'overlay-demo': {
    title: '气泡浮层示例',
    content: <><p>产品里的问号帮助都用同一个组件，可以放多段文字或操作控件。</p><p>点击外部、关闭按钮或按 Esc 收起。</p></>,
  },
  'node-documents': {
    title: '行动与表达',
    content: <><p>两个文档属于同一个节点：行动是事实，表达是你想让人看到的兴趣和态度。</p><p>节点可以只写行动不写表达；需要补充或修改表达时，随时在节点里通过 AI 生成即可，不受是否被接续限制。</p></>,
  },
  'archive-formation': {
    title: '形成过程',
    content: <><p>行动和表达来自同一条连续 AI 对话；修改表达会继续这条对话，不另拆一份聊天记录。</p><p>表达可以首次填写、修改、继承或清空，继承内容会标明来源节点。引用背景只说明已知关系，不代表 AI 每次请求的完整输入。</p></>,
  },
  'reference-relationship': {
    title: '引用关系',
    content: <><p>实线是行动接续，虚线是表达之间的引用。引用用于和其他人的表达建立联系，并写明你的观点。</p><p>引用态度分为认可、质疑和反对；所有态度都必须填写观点。</p></>,
  },
  'action-workspace': {
    title: '行动',
    content: <><p>这里直接填写本次实际行动，不经过 AI。空图时创建唯一开始节点；已有节点时可接续任意节点继续推进或分叉，表达留空不影响发布。</p><p>发布后随时可以在节点里用 AI 生成或修改表达。引用其他分支表达时可以选择认可、质疑或反对，并写一段观点。</p></>,
  },
  'expression-workspace': {
    title: '表达的背景',
    content: <><p>对话会带入整条支链的行动事实和有效表达，其他分支不作为已知事实。</p><p>这里只改当前表达，行动保持原样。表达写这串行动和引用表达的关系，保留推理过程，不写成最终结论或攻略；要清空表达，可以在对话中说明。想要默认稿时直接说“给我一个默认效果的表达”。</p></>,
  },
  'graph-relationship': {
    title: '节点关系',
    content: <><p>圆圈里的数字是节点编号；“深度”是结构层级，起点为 1，后续节点取直接来源的最高深度加 1。</p><p>实线是行动接续，虚线是表达引用；连线标记表示认可、质疑或反对。</p><p>绿色路径是当前高亮链路，蓝灰节点是合入背景；外圈表示当前选择。节点详情右上角可以高亮、定位或隐藏详情。</p><p>拖动空白处平移，滚轮或触控板缩放；按 Esc 或点击右上角关闭按钮可返回刚才的列表位置。</p></>,
  },
} satisfies Record<string, HelpEntry>

export type HelpKey = keyof typeof HELP_CONTENT
