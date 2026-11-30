# 真实后端写入契约

状态：当前已实现的业务写入规则。认证、响应外壳和错误码见 [请求契约](api-request-contract.md)，图片和 AI 的 DTO 见 [外部能力契约](backend-external-contract.md)。前端只提交确认参数，不能直接伪造 AI 文稿、对话、作者身份或引用快照。

## 通用规则

- 写入使用 POST 和 JSON；认证、响应外壳、错误码见 [请求契约](api-request-contract.md)。
- 请求不能指定操作者；事务内重新检查账户状态和认证版本。
- 图、节点、资产和生成任务使用小写 UUID；不接受短 ID、别名或非 UUID 资源标识。
- `graphs/create`、`actions/create` 和 `ai/generate` 携带 UUID 格式的 `Idempotency-Key`。服务端按账号 + 操作 + key 隔离；同键同内容重放第一次结果，同键不同内容返回 409／10005。结果至少保留 24 小时。
- 更新必须携带 `expectedVersion`；版本不符返回 409／10005。资料和精选共用账户版本，图资料独立版本，表达修改使用节点版本；发布行动不增加图资料版本。
- 写入使用 GORM 事务和 READ COMMITTED 隔离，按账号、凭据、图、对话顺序加锁。图内发布、文档修改、图资料修改和删除共用图行锁。
- 表间只使用 UUID 逻辑关联，不建数据库外键；存在性、归属和删除一致性由用例保证。

## 图

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/graphs/create` | `title`、`description` | `GraphView`，空图，版本 1 |
| `/graphs/update` | `graphUuid`、`expectedVersion`、`title`、`description`、`avatarAssetUuid`、`backgroundAssetUuid`、`actionPrompt`、`expressionPrompt`（每份最多 512 字，空字符串表示使用平台默认） | 更新后的 `GraphView` |
| `/graphs/delete` | `graphUuid`、`expectedVersion`、`expectedNodeCount` | `null` |

- 名称最多 32 个字符；简介最多 512 个字符，按 Markdown 原文保存并渲染。
- 创建者和行动贡献数量前三位用户可以修改图资料；没有权限返回 403。
- 头像和背景只能使用当前用户拥有的 ready 资产 UUID；不能传 data URL、第三方 URL 或新引用他人资产。`null` 或省略表示移除图片。
- 图级提示词只有行动和表达两份，可编辑，留空时使用平台默认。
- 删除要求当前用户是唯一参与者。重新检查资料版本和确认过的行动数量；已有他人参与返回 403，版本或数量变化返回 409。删除只隐藏图并清理关注、精选关系，不级联删除行动和文档。

## 行动发布

`POST /actions/create` 只确认服务端生成结果：

```ts
type CitationInput = {
  sourceUuid: string
  stance?: 'adopt' | 'doubt' | 'reject'
  opinion?: string
}

type CreateActionInput = {
  graphUuid: string
  generationUuid: string
  parentUuid?: string
  mergedParentUuids: string[]
  sourceVersions: { nodeUuid: string; version: number }[]
  citations: CitationInput[]
  images: { assetUuid: string; alt: string }[]
}
```

标题、行动正文、表达和形成对话全部从 `generationUuid` 指向的服务端记录读取。发布请求不能指定标题、正文、对话、作者、编号或时间；只能补充引用态度和图片。

确认前检查：

- 生成成功且未确认，属于当前提交者和当前图；不能确认他人的草稿，也不能重复使用已确认生成。
- 输入消息和输出完整；生成后本人没有追加新消息。共享对话中的他人私有消息不能进入公开形成过程。
- 生成快照中的来源、版本、表达和引用态度未变化；变化返回 409，要求重新生成。
- 一个行动节点就是一个 Action，同时承载一份 Paper（表达）；可以没有引用，也可以引用同图其他人的已发布表达。
- 主要来源和引用表达都必须出现在 `sourceVersions`；每个来源都带版本，版本变化返回 409。
- 引用只能指向其他人的表达，不能引用自己的表达；来源作者由服务端校验，不能只信客户端。
- 引用默认 `adopt`，`doubt`／`reject` 必须提供非空 `opinion`；`adopt` 也可以写观点。
- 引用快照由服务端从被引用表达的当前已发布版本生成并随引用保存；客户端不能提交或改写快照。
- 来源必须是同图节点；最多 50 个直接来源；重复来源、图外来源、表达尚未发布或空表达都拒绝。
- 服务端沿直接来源重建历史并去重，节点编号在图锁内分配，层级为最大直接来源层级加一。
- 引用态度不阻止发布，不引入申请、作者批准或管理员审核。
- 表达沿主要来源继承；主要来源没有可继承表达时创建待生成文档，不退回祖先表达。
- 配图最多 12 张，使用当前用户已就绪的资产；每张备注必填且最多 30 个字符，不能重复。图片必须与生成正文中的占位符一致。

行动、文档状态和版本、引用快照与观点、编号、配图、生成确认和幂等回执在同一事务提交；失败全部回滚，编号不消耗。

## 表达修改

```ts
type DocumentUpdate =
  | { mode: 'inherit' }
  | { mode: 'clear' }
  | { mode: 'update'; markdown: string }
```

- `update` 正文必须非空，最多 100000 个字符；`inherit`／`clear` 不附带 Markdown。
- 只允许节点作者修改，且节点不能再有后续引用；版本过期或节点已变化返回 409。
- 表达修改必须确认本节点连续对话中的服务端生成结果，不新建行动，不覆盖原始事实。
- 表达修改不重新判定已有引用；引用保存的是引用当时的快照和态度。

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/expressions/update` | `nodeUuid`、`expectedVersion`、`generationUuid`、可选 `expressionTitle`（最多 32 字；不传时使用 AI 生成的表达标题） | 更新后的 `ActionView` |
| `/actions/publish-document` | `nodeUuid`、`expectedVersion`、`kind: 'expression'` | 更新后的 `ActionView` |
| `/comments/expression/create` | `expressionNodeUuid`、`body`（最多 500 字）、可选 `parentUuid` | 新评论 |
| `/comments/expression/delete` | `commentUuid` | 空结果 |
| `/likes/expression/set` | `expressionNodeUuid`、`liked` 布尔值 | 点赞状态和总数 |
| `/notifications/set` | `notificationUuid`、`read` 布尔值 | 空结果 |
| `/notifications/read-all` | 无业务参数 | 空结果 |

## 资料、精选与关注

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/profiles/update` | `expectedVersion`、`name`、`gender`、`bio`、`locationCode`、`avatarAssetUuid`、`backgroundAssetUuid` | 当前 `AccountView` |
| `/profiles/highlights-set` | `expectedVersion`、`expressionNodeUuids` | 当前 `AccountView` |
| `/following/set` | `kind`、`targetUuid`、`following` | `FollowingView` |

- 资料只能修改当前账户。昵称最多 32 个 Unicode 码点；简介最多 512 个 Unicode 码点；性别为 `unknown`／`male`／`female`。
- 图片资产规则与图资料相同；资料和精选分开保存，互不覆盖。
- 精选最多 5 个，顺序按数组。只允许本人分支上的非空本人表达；不能精选他人表达、重复节点、已删除图或已清空表达。
- 关注必须显式提供布尔值。不能关注自己、不可用用户或还没有行动的图；取消关注允许清理已不可见对象。

## 原子性

创建、发布、文档确认、图删除、资料、精选和关注均在同一业务事务内提交。任一步失败全部回滚；编号、引用快照和幂等回执不会留下半成品。
