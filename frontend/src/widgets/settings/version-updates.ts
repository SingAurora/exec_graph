export type VersionUpdate = {
  version: string
  date: string
  title: string
  items: readonly string[]
}

/**
 * 版本记录。
 *
 * 每次部署前在数组顶部追加一条，并同步更新 version/date。
 * 第一条自动视为当前版本，版本更新页据此显示“最新”。
 */
export const versionUpdates: readonly VersionUpdate[] = [
  {
    version: 'v0.5.0',
    date: '2026-12-06',
    title: '发现、资料卡与交互精简',
    items: [
      '发现页新增高被引用户目录，支持表达按高被引排序，全站移除点赞与评论',
      '引用改为全部态度必填观点，点击进入引用详情并支持源表达直达',
      '个人资料卡支持悬浮预览与点击直达主页，展示紧凑 Markdown 简介及表达/行动/被引用图标统计',
      '图与用户统计统一为图标加悬浮提示，个人主页移除行动热力图',
      '全站搜索改为回车生效并移除引用搜索，精简未登录主页并将备案固定在左下角',
    ],
  },
  {
    version: 'v0.4.0',
    date: '2026-11-19',
    title: '图资料与阅读体验',
    items: [
      '图标题限制 32 字、图简介限制 512 字，支持 Markdown 显示',
      '图设置增加重置、提示词编辑外观和统一标题层级',
      '探索、表达、行动、搜索、设置统一固定高度面板',
      '个人资料和图设置增加重置按钮',
    ],
  },
  {
    version: 'v0.3.0',
    date: '2026-11-18',
    title: '图片与内容发现',
    items: [
      'Markdown 图片增加加载占位和失败占位',
      '头像裁剪修复视口测量滞后导致的露边',
      '发现的图搜索改为服务端搜索，空图也可以找到',
      '空图可以关注，个人图列表只显示自己发起的图',
    ],
  },
  {
    version: 'v0.2.0',
    date: '2026-11-11',
    title: '云端草稿与媒体整理',
    items: [
      '工作区草稿迁移到云端，移除 IndexedDB 本地草稿',
      '草稿 7 天未访问自动清理，图片绑定草稿 owner',
      '图片按业务单 owner 管理，替换或删除后异步回收',
      '草稿图片支持 Worker 压缩和上传状态提示',
    ],
  },
]

export const currentVersion = versionUpdates[0]
