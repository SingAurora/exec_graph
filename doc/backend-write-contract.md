# 真实后端写入契约

状态：当前已实现的业务写入规则。认证、响应外壳和错误码见 [请求契约](api-request-contract.md)，图片和平台 AI 接入细节见 [外部能力契约](backend-external-contract.md)。前端只提交确认参数，不能直接伪造 AI 文稿、对话、作者身份或引用快照。

## 通用规则

- 写入使用 POST 和 JSON；认证、响应外壳、错误码见 [请求契约](api-request-contract.md)。
- 请求不能指定操作者；事务内重新检查账户状态和认证版本。
- 引文图、观点、个人行动、问题、资产和生成记录使用小写 UUID；不接受短 ID、别名或非 UUID 资源标识。
- `graphs/create`、`problems/create`、`problems/answer/create` 携带 UUID 格式的 `Idempotency-Key`；`expressions/chat/generate` 使用请求体内的 `requestKey`。服务端按账号 + 操作 + 键隔离；同键同内容重放第一次结果，同键不同内容返回 409／10005。
- 更新必须携带版本乐观锁（`expectedVersion` 或 `version`，依端点 DTO 而定）；版本不符返回 409／10005。资料和精选共用账户版本，引文图资料独立版本，个人行动与观点各自独立版本。
- 写入使用 GORM 事务和 READ COMMITTED 隔离；表间只使用 UUID 逻辑关联，不建数据库外键，存在性、归属和删除一致性由用例事务保证。

## 引文图

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/graphs/create` | `title`、`description`、`descriptionMarkdown` | `GraphView`，空图，版本 1 |
| `/graphs/update` | `graphUuid`、`expectedVersion`、`title`、`description`、`descriptionMarkdown`、`avatarAssetUuid`、`backgroundAssetUuid`、`expressionPrompt`（最多 512 字，留空使用平台默认） | 更新后的 `GraphView` |
| `/graphs/delete` | `graphUuid`、`expectedVersion`、`expectedNodeCount` | `null` |

- 名称最多 32 个字符；简介最多 512 个字符，按 Markdown 原文保存并渲染。
- 创建者和贡献前三位用户可以修改图资料；无权限返回 403。
- 头像和背景只能使用当前用户拥有的 ready 资产 UUID；不能传 data URL、第三方 URL 或他人资产。`null` 或省略表示移除图片。
- 图级提示词可编辑（当前前端入口暂隐藏，后端能力完整保留），留空时使用平台默认。
- 删除要求当前用户是唯一参与者，并重新检查资料版本与已有内容数量；已有他人参与返回 403，版本或数量变化返回 409。删除仅逻辑隐藏图并清理关注关系。

## 个人行动库

行动归属个人（不绑定单张引文图），直接由作者记录，不经过 AI，可被多张图的观点作为客观依据复用。

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/actions/create` | `title`（最多 64 字）、`markdown`（非空，最多 8192 字）、可选 `images`（最多 9 张）、可选 `usedSkills`（最多 8 个） | `ActionView` |
| `/actions/update` | `actionUuid`、`title`、`markdown`、`version`、可选 `images`、可选 `usedSkills` | 更新后的 `ActionView` |
| `/actions/delete` | `actionUuid` | `{ "deleted": true }` |

- 仅作者本人可修改或删除自己的个人行动；修改必须匹配 `version`。
- 行动配图接受本人已上传的 ready 资产 UUID 或受支持的外链结构，最多 9 张；绑定后由单 owner 图片生命周期保护。
- 传入 `usedSkills` 时会在同一事务内按 `(userUuid, name)` 幂等更新作者个人 Skill 清单的最新版并建立 `action_skills` 轻量关联；编辑行动时若省略 `usedSkills` 则保留原有 Skill 关联。

## 个人 Skill 清单

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/skills/upsert` | `name`（1~64 字）、可选 `summary`（最多 256 字）、可选 `content`（最多 32768 字） | 最新版 `SkillView` |
| `/skills/delete` | `skillUuid` | `{ "deleted": true }` |

- 个人 Skill 清单只保存当前最新版（无修订历史表）；同名更新原地覆盖并递增 `version`。
- 删除采用软删除：从个人主页清单与详情隐藏，但历史行动中的 `action_skills` 保留名称兜底（前端展示「曾使用 Skill：xxx（已移除）」）。

## 观点（表达）与引文网络

观点归属某张引文图，基于「引文图提示词 + 个人行动依据 + 引用的观点（支持同图与跨图） + 可选目标问题」与平台固定 AI 协作对话产生，经作者确认生成结果后原子发布或更新。

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/expressions/chat/generate` | `graphUuid`、可选 `expressionUuid`/`conversationUuid`、`requestKey`、`actionUuids`（最多 10 条）、`citations`（最多 10 条）、可选 `problemUuid`、`message`；携带 `Accept: text/event-stream` 时启用实时 SSE 推送 | 默认返回标准 JSON `GenerateResult`（含 `conversationUuid`、`generationUuid`、`reply`、`title`、`markdown`、回填后的 `citations`、`problemRuleSatisfied`、`problemRuleFeedback`、只读检索轨迹 `toolTraces` 与候选推荐 `suggestedActions`/`suggestedCitations`）；SSE 模式依次推送 `status`/`tool_start`/`tool_done`/`result`/`error` 帧（前置鉴权或入参错误仍返回标准 JSON 4xx） |
| `/expressions/create` | `generationUuid` | 新发布的 `ExpressionDetailView` |
| `/expressions/update` | `expressionUuid`、`generationUuid`、`version` | 更新后的 `ExpressionDetailView` |
| `/expressions/delete` | `expressionUuid` | `{ "deleted": true }` |

- 观点标题最多 64 字，正文最多 16384 字；前端不能直接传正文覆盖 AI 生成结果，必须提交服务端登记的 `generationUuid`（或通过 MCP 草稿由用户在网页端确认发布）。
- **观点配图与单 owner 拷贝隔离**：观点正文（含 `html-widget`）引用已有站内图片（例如某条行动的配图）时，服务端会自动克隆一份全新独立资产并改写正文里的 `assetUuid`，使观点与原行动的图片生命周期彻底解耦；编辑或删除观点时同步回收不再引用的观点专属图片。
- **行动依据**：最多勾选 10 条本人有效个人行动。
- **正式引用**：最多引用 10 条未删除既有观点（**支持同图与跨图引用**），全局防循环引用且禁止引用当前观点自身。引用本人既有观点时，说明固定为系统文案（`延续本人既有观点`）；引用他人观点时，必须填写非空引用说明（`opinion`，最多 256 字，网页协作对话中由 AI 根据对话内容提炼回填，MCP 草稿由本地 AI 直接给出），缺任一条均拒绝发布。节点关系图仅呈现本引文图内存在引用连线的节点，未与本图节点建立连线的观点完整展示在观点列表中。
- **关联问题**：最多关联 1 个同图问题；关联后须在 AI 协作对话中通过规则核验（`problemRuleSatisfied === true`）才能发布，发布或更新时自动同步更新该问题的回答记录。
- **删除观点**：仅作者本人可删除；删除后同步清理关联精选与引用索引，保留他人已引用的历史快照不破坏语义。

## 云端工作区草稿

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/drafts/getInfo` | Query：`type`（`personal_action` / `expression`）、可选 `graphUuid`/`nodeUuid`/`parentUuid` | `DraftView` 或 `null` |
| `/drafts/save` | `scope`（`type`、`graphUuid`、`nodeUuid`、`parentUuid`）、`payload`（JSON，上限 512 KiB）、`assetUuids`、`expectedVersion` | `DraftView` |
| `/drafts/delete` | `scope` | `null` |

- `personal_action` 草稿不传 `graphUuid`；`expression` 草稿按 `graphUuid` + 目标观点区分，并配合 `GET /expressions/draft/getInfo` 实时还原对话历史、最新候选草稿与仍有效的行动/引用/问题关联。
- 前端在 `payload` 中写入 `schemaVersion`，功能结构演进导致版本不匹配时自动清空旧草稿并删除远端残留。

## 图下问题与规则核验

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/problems/create` | `graphUuid`、`title`（最多 64 字）、`ruleText`（Markdown，最多 2048 字），需携带 `Idempotency-Key` | 新建的 `ProblemView` |
| `/problems/update` | `problemUuid`、`expectedVersion`、`title`、`ruleText` | 更新后的 `ProblemView` |
| `/problems/answer/create` | `problemUuid`、`nodeUuid`（同图本人非空观点），需携带 `Idempotency-Key` | `ProblemAnswerView`（含合规状态与 `reviewReasoningMarkdown`） |

- 任意登录用户可在公开引文图下发起问题；仅发起人可修改标题与规则（需匹配 `expectedVersion`）。
- 所有问题统一采用单一口径：通过规则核验的回答都会收入该问题的有效回答列表并累加回答计数。
- 评审模型接收保留文档结构的规则文字（图片及其 alt/URL 在评审前剥离），并输出公开透明的 `reviewSummary` 与 `reviewReasoningMarkdown`（不复述规则原文）。

## 资料、精选、关注与通知

| 路径 | 请求 | 成功 data |
| --- | --- | --- |
| `/profiles/update` | `expectedVersion`、`name`、`gender`、`bio`、`bioMarkdown`、`locationCode`、`avatarAssetUuid`、`backgroundAssetUuid` | 当前 `AccountView` |
| `/profiles/highlights-set` | `expectedVersion`、`expressionNodeUuids`（最多 5 个本人观点 UUID） | 当前 `AccountView` |
| `/following/set` | `kind`（`user`／`graph`／`problem`）、`targetUuid`、`following` | `FollowingView` |
| `/notifications/set` | `notificationUuid`、`read` 布尔值 | 空结果 |
| `/notifications/read-all` | `type`：`expression_published`（同步清理 `problem_answer_accepted`）、`problem_answer_accepted`、`citation_created` 或 `problem_best_replaced` | 空结果 |
| `/notifications/problem/read` | `problemUuid`、`throughNotificationUuid` | 空结果 |

- 资料只能修改当前账户。昵称最多 32 字，简介最多 512 字；性别为 `unknown`／`male`／`female`；资料与精选独立保存。
- 精选最多 5 个本人公开观点，按数组顺序展示。
- 关注必须显式提供布尔值；关注用户、关注引文图与关注问题的新观点均汇总至「关注 → 观点」并计入未读；他人引用当前用户观点（无论是否关注对方）与关注用户发出的非自引引用均汇总至「关注 → 引用」并计入未读。

## 原子性

引文图操作、个人行动写入、观点确认发布/更新/删除、问题评审落库、资料精选与关注设置均在各自业务事务内提交；任一步失败全部回滚，不留半成品。
