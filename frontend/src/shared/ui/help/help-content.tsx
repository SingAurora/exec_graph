import type { ReactNode } from 'react'

/** 所有问号帮助的标题和内容集中在这里，便于统一调整文案。 */
export type HelpEntry = { title: string; content: ReactNode }

export const HELP_CONTENT = {
  'graph-description': {
    title: '引文图简介',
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
    title: '引文图提示词',
    content: <><p>默认提示词分别规定行动如何说明、观点如何解释行动与引用关系。</p><p>有编辑权限的人可以修改并保存；留空或恢复默认时使用平台默认提示词，保存后立即用于本引文图后续生成。</p></>,
  },
  'overlay-demo': {
    title: '气泡浮层示例',
    content: <><p>产品里的问号帮助都用同一个组件，可以放多段文字或操作控件。</p><p>点击外部、关闭按钮或按 Esc 收起。</p></>,
  },
  'node-documents': {
    title: '行动与观点',
    content: <><p>两个文档属于同一个节点：行动是事实，观点是你想让人看到的判断和态度。</p><p>节点可以只写行动不写观点；需要生成或修改观点时，随时在节点里通过 AI 完成即可，不受是否被接续限制。</p></>,
  },
  'archive-formation': {
    title: '形成过程',
    content: <><p>行动和观点来自同一条连续 AI 对话；修改观点会继续这条对话，不另拆一份聊天记录。</p><p>观点可以首次生成、修改、继承或清空，继承内容会标明来源节点。引用背景只说明已知关系，不代表 AI 每次请求的完整输入。</p></>,
  },
  'reference-relationship': {
    title: '引用关系',
    content: <><p>实线是行动接续（实验数据推进），虚线是观点之间的引用（论文间互相引证）。</p><p>正式引用在生成或修改观点时建立，分为认可、质疑和反对，均必须填写引用理由；任意读者也可以直接在观点下方发表轻表态。</p></>,
  },
  'action-workspace': {
    title: '行动',
    content: <><p>这里直接填写本次实际行动，不经过 AI。空引文图时创建起始节点的行动；已有节点时可接续任意节点继续推进或分叉，只记录行动事实即可发布。</p><p>需要发表观点或引用他人观点时，发布后在节点里通过 AI 生成或修改观点。</p></>,
  },
  'expression-workspace': {
    title: '观点的背景',
    content: <><p>对话会带入整条支链的行动事实与你在「引用观点」中选择的他人观点，其他无关分支不作为已知事实。</p><p>这里只改当前观点和本节点的正式引用关系，行动事实保持原样；修改引用后请让 AI 重新整理一轮再发布。</p></>,
  },
  'graph-relationship': {
    title: '节点关系',
    content: <><p>圆圈里的数字是节点编号；“深度”是结构层级，起点为 1，后续节点取直接来源的最高深度加 1。</p><p>实线是行动接续，虚线是观点引用；连线标记表示认可、质疑或反对。</p><p>绿色路径是当前高亮链路，蓝灰节点是合入背景；外圈表示当前选择。节点详情右上角可以高亮、定位或隐藏详情。</p><p>拖动空白处平移，滚轮或触控板缩放；按 Esc 或点击右上角关闭按钮可返回刚才的列表位置。</p></>,
  },
} satisfies Record<string, HelpEntry>

export type HelpKey = keyof typeof HELP_CONTENT
