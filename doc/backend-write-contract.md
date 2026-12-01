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
| `/graphs/create` | `title`、`description`、`descriptionMarkdown` | `GraphView`，空图，版本 1 |
| `/graphs/update` | `graphUuid`、`expectedVersion`、`title`、`description`、`descriptionMarkdown`、`avatarAssetUuid`、`backgroundAssetUuid`、`expressionPrompt`（最多 512 字，空字符串表示使用平台默认） | 更新后的 `GraphView` |
| `/graphs/delete` | `graphUuid`、`expectedVersion`、`expectedNodeCount` | `null` |

- 名称最多 32 个字符；简介最多 512 个字符，按 Markdown 原文保存并渲染。
- 创建者和行动贡献数量前三位用户可以修改图资料；没有权限返回 403。
- 头像和背景只能使用当前用户拥有的 ready 资产 UUID；不能传 data URL、第三方 URL 或新引用他人资产。`null` 或省略表示移除图片。
- 图级提示词只有表达一份，可编辑，留空时使用平台默认。
- 删除要求当前用户是唯一参与者。重新检查资料版本和确认过的行动数量；已有他人参与返回 403，版本或数量变化返回 409。删除只隐藏图并清理关注、精选关系，不级联删除行动和文档。

## 创建节点

`POST /actions/create` 直接创建节点，不经过 AI：

```ts
type CitationInput = {
  sourceUuid: string
  version: number
  stance?: 'adopt' | 'doubt' | 'reject'
  opinion?: string
}

type CreateActionInput = {
  graphUuid: string
  parentUuid?: string
  parentVersion?: number
  actionMarkdown: string
  citations: CitationInput[]
}
```

- 行动正文必须非空，最多 100000 字符；节点编号在图锁内分配。
- 每个节点由服务端生成唯一的 6 位展示标识 `code`（同时包含大写、小写和数字），客户端不能指定；冲突时重新生成。
- 有 `parentUuid` 时必须同时提供 `parentVersion`，只能接续同图终点；没有父节点也可以创建独立 Action。
- 表达不在创建请求中提交，节点创建时表达为空；之后由作者用 AI 生成或修改。
- 引用可以没有；最多 50 条。一般情况下不会引用他人，引用用于带着自己的行动与他人建立联结。每条引用必须指向同图其他人的已发布、非空表达，并携带当前版本。
- 引用态度对应人与人之间的联结：`adopt`（认可，默认）、`doubt`（质疑）、`reject`（反对）；`doubt`／`reject` 必须有非空 `opinion`，`adopt` 也可以写观点。
- 引用快照由服务端从被引用表达的当前已发布版本生成；客户端不能提交或改写快照。
- 一个行动节点就是一个 Action，同时承载一份表达；节点编号、层级、父引用、引用快照和幂等回执在同一事务提交。
- 行动非空即可发布；表达为空不阻塞节点接续。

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
| `/notifications/read-all` | `type`：`expression_published` 或 `citation_created` | 空结果 |

## 资料、精选与关注

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/profiles/update` | `expectedVersion`、`name`、`gender`、`bio`、`bioMarkdown`、`locationCode`、`avatarAssetUuid`、`backgroundAssetUuid` | 当前 `AccountView` |
| `/profiles/highlights-set` | `expectedVersion`、`expressionNodeUuids` | 当前 `AccountView` |
| `/following/set` | `kind`、`targetUuid`、`following` | `FollowingView` |

- 资料只能修改当前账户。昵称最多 32 个 Unicode 码点；简介最多 512 个 Unicode 码点；性别为 `unknown`／`male`／`female`。`bioMarkdown` 和 `descriptionMarkdown` 默认 `false`，关闭时以纯文本展示并去掉 Markdown 标记。
- 图片资产规则与图资料相同；资料和精选分开保存，互不覆盖。
- 精选最多 5 个，顺序按数组。只允许本人分支上的非空本人表达；不能精选他人表达、重复节点、已删除图或已清空表达。
- 关注必须显式提供布尔值。不能关注自己、不可用用户或还没有行动的图；取消关注允许清理已不可见对象。
- 关注图和关注用户互不替代：关注图只影响该图的新表达，关注用户只影响该用户发起的引用。
- 全部已读必须指定通知类型，只清理当前表达或引用列表，不影响另一类未读通知。

## 原子性

创建、发布、文档确认、图删除、资料、精选和关注均在同一业务事务内提交。任一步失败全部回滚；编号、引用快照和幂等回执不会留下半成品。
