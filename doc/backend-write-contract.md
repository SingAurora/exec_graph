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
  opinion: string
}

type CreateActionInput = {
  graphUuid: string
  parentUuid?: string
  parentVersion?: number
  actionMarkdown: string
}
```

- 行动正文必须非空，最多 4096 字符；节点编号在图锁内分配。
- 每个节点由服务端生成唯一的 6 位展示标识 `code`（同时包含大写、小写和数字），客户端不能指定；冲突时重新生成。
- 空图时创建唯一开始节点（不传 `parentUuid`）；已有节点时必须提供 `parentUuid` 和 `parentVersion`，可接续同图任意已有节点（允许从历史节点分叉，不限于终点）。
- 创建行动只记录行动事实（实验数据），不再在创建节点时提交引用或表达；正式引用在表达 AI 生成与确认发布流程中建立。
- 行动非空即可发布；表达为空不阻塞节点接续。
- 作者可通过 `POST /actions/update`（`{ nodeUuid, expectedVersion, actionMarkdown }`）单独修订自己发布的行动正文，不影响已发布的表达、已有引用快照或后续子节点。

## 表达修改、正式引用与表达轻表态

```ts
type DocumentUpdate =
  | { mode: 'inherit' }
  | { mode: 'clear' }
  | { mode: 'update'; markdown: string }
```

- `update` 正文必须非空，最多 100000 个字符；`inherit`／`clear` 不附带 Markdown。
- 只允许节点作者修改，版本过期或节点已变化返回 409；节点被接续后仍可随时通过 AI 补充或修改表达。
- 正式引用（`CitationInput`）发生在**表达 → 表达**之间，最多 50 条：随表达生成请求提交并由 AI 对话推理使用，确认 `/expressions/update` 时同步替换本节点发出的正式引用关系；不允许引用当前节点自身或后代节点（防循环），允许引用图内本人其他节点的表达或直接接续父节点，每条引用必须指向同图内的非空表达并填写非空 `opinion`（`adopt` / `doubt` / `reject`）。
- 表达修改不重新判定已有他人对本节点的引用；他人引用保存的是引用当时的快照和态度。
- 任意登录用户均可通过 `/expressions/stance/set` 在他人已有非空表达下方发表一条轻表态（`adopt` / `doubt` / `reject`，附带说明均选填、最多 256 字，不可对自己的表达表态，每人每条表达保留最新一条，可随时更新或撤回；轻表态与表达中的正式引用快照互不锁定，但生成表达添加引用时可自动预填已有轻表态），不要求先创建行动节点。

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/expressions/update` | `nodeUuid`、`expectedVersion`、`generationUuid`、可选 `expressionTitle`（最多 32 字；不传时使用 AI 生成的表达标题） | 更新后的 `ActionView` |
| `/expressions/clear` | `nodeUuid`、`expectedVersion`（仅作者可用，写入 `clear` 版本并同步清理发出引用、轻表态与个人精选，不动行动正文与他人引用快照） | 更新后的 `ActionView` |
| `/expressions/stance/set` | `nodeUuid`、`stance`（`adopt`/`doubt`/`reject`）、可选 `opinion`（选填，最多 256 字） | `ExpressionStanceList` |
| `/expressions/stance/delete` | `nodeUuid` | `ExpressionStanceList` |
| `/notifications/set` | `notificationUuid`、`read` 布尔值 | 空结果 |
| `/notifications/read-all` | `type`：`problem_answer_accepted`、`citation_created` 或 `problem_best_replaced` | 空结果 |
| `/notifications/problem/read` | `problemUuid`、`throughNotificationUuid`（当前账号该话题的更新截止点） | 空结果 |

## 图下问题与演进评审

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/problems/create` | `graphUuid`、`title`（最多 64 字）、`citationRule`（`cite_best` / `cite_latest` / `open`）、`ruleText`（最多 2048 字），需携带 `Idempotency-Key` | 新建的 `ProblemView` |
| `/problems/update` | `problemUuid`、`expectedVersion`、`title`、`citationRule`、`ruleText` | 更新后的 `ProblemView` |
| `/problems/answer/create` | `problemUuid`、`nodeUuid`（需属于同图本人含非空表达节点，且尚未作为有效回答关联其他问题），需携带 `Idempotency-Key` | `ProblemAnswerView`（含合规状态、最佳代数与 `reviewReasoningMarkdown`） |

- 任意登录用户可在公开行动图下发起问题；仅有问题发起人可修改问题规则（需匹配 `expectedVersion`）。
- `ruleText` 是问题的 Markdown 正文。详情页展示完整规则及其图片，问题列表只展示规则摘要。评审模型接收保留文档结构的规则文字，图片及其替代文字和地址在评审前移除。
- 每条表达最多作为有效回答关联一个问题；若该节点已关联当前或其它问题（`accepted`），服务端拒绝再次提交。
- 存在有效回答后，`cite_best` 要求回答节点已显式引用当前最佳回答，`cite_latest` 要求已显式引用上一条有效回答；不满足时服务端拒绝。
- 首条通过规则校验的合规回答自动成为第 1 代最佳；后续合规回答由平台分析 AI 对照问题规则与当前最佳回答生成公开透明的中文推理链（`reviewReasoningMarkdown`），判定超越时递增 `bestGeneration` 并向原擂主写入 `problem_best_replaced` 通知（本人自刷不发）。
- 未通过规则校验的提交记录为 `rejected`，保留拒绝理由与推理链供作者修改表达后重新提交。

## 资料、精选与关注

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/profiles/update` | `expectedVersion`、`name`、`gender`、`bio`、`bioMarkdown`、`locationCode`、`avatarAssetUuid`、`backgroundAssetUuid` | 当前 `AccountView` |
| `/profiles/highlights-set` | `expectedVersion`、`expressionNodeUuids` | 当前 `AccountView` |
| `/following/set` | `kind`（`user`／`graph`／`problem`）、`targetUuid`、`following` | `FollowingView` |

- 资料只能修改当前账户。昵称最多 32 个 Unicode 码点；简介最多 512 个 Unicode 码点；性别为 `unknown`／`male`／`female`。`bioMarkdown` 和 `descriptionMarkdown` 默认 `false`，关闭时以纯文本展示并去掉 Markdown 标记。
- 图片资产规则与图资料相同；资料和精选分开保存，互不覆盖。
- 精选最多 5 个，顺序按数组。只允许本人分支上的非空本人表达；不能精选他人表达、重复节点、已删除图或已清空表达。
- 关注必须显式提供布尔值。可关注未删除的图及其话题、可用的其他用户。取消关注允许清理已不可见对象。
- 话题关注从操作成功后开始接收新有效回答与规则更新，发起更新者本人不收通知。取消关注移除该话题的关注动态。图关注供回访，用户关注接收该用户发起的引用。
- 全部已读必须指定通知类型，只清理当前表达或引用列表，不影响另一类未读通知。

## 原子性

创建、发布、文档确认、图删除、资料、精选和关注均在同一业务事务内提交。任一步失败全部回滚；编号、引用快照和幂等回执不会留下半成品。
