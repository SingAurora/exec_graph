# AI 提示词清单

状态：2026-11-22 当前实现。AI 只负责按图的内容方向生成和修改草稿；不再有独立的内容核验或发布门槛。修改生成规则时同步 [rules.go](../backend/internal/application/generation/rules.go) 和本文。

## 1. 总览

| 层级 | 当前内容 | 位置 |
| --- | --- | --- |
| 生成规则 | 公共约束 + 按模式选择的生成规则 | `generationRulesFor(mode)`，[rules.go](../backend/internal/application/generation/rules.go) |
| 图内容方向 | 行动、表达、约定三种模式的方向说明 | `GET /api/commands/ai/prompt-defaults`，[prompt_defaults.go](../backend/internal/application/generation/prompt_defaults.go) |
| 对话与来源背景 | 历史消息、可达事实、直接来源、有效表达／约定 | `contextSnapshot`，[prompt.go](../backend/internal/application/generation/prompt.go) |
| 程序校验 | JSON、必填字段、长度、UUID、图片格式 | generation / action 用例 |

真实生成走 `POST /api/commands/ai/generate`，对话修订走 `POST /api/commands/ai/chat`。浏览器不提交 system prompt、模型密钥或上游地址。

## 2. 内容方向

图设置中的“内容方向”展示并允许编辑行动、表达、约定三种方向文本，但当前保存能力未开放：

- `GET /api/commands/ai/prompt-defaults` 只返回 `action`、`expression`、`agreement`；
- JSON 输出契约和核验规则不再返回前端，固定留在服务端；
- 内容方向只描述写作取向，不决定是否允许发布；
- 用户可以在对话中解释、补充或纠正 AI 的删改。

## 3. 生成系统提示词

生成提示词按模式拆分，由 `generationRulesFor(mode)` 选择，每次只携带当前模式需要的规则。提示词版本为 `action-evidence-v23`。

| 常量 | 作用 |
| --- | --- |
| `generationCommonRules` | 数据边界、来源边界、事实/主观边界、行动回顾语义、reply |
| `actionRules` | 行动目标、回顾语义、正文、来源 reviews、图片 |
| `expressionRules` | 表达目标、兴趣/态度、行动依据、标题（最多 32 字） |
| `agreementRules` | 约定目标、向后约定、条件可判断 |

## 4. 服务端快照字段

字段定义在 [prompt.go](../backend/internal/application/generation/prompt.go)：

| 字段 | 含义 |
| --- | --- |
| `mode` | `action`、`expression`、`agreement` |
| `actorUuid` | 当前操作者；只整理此人的报告和行动 |
| `nodeUuid` | 表达／约定模式下的当前节点 |
| `reports` | 同一账号在本对话中的用户消息和本轮输入 |
| `guide` | 历史字段；当前为空 |
| `images` | 本轮上传图片的 ref 和用户备注 |
| `hasParent` | 行动模式是否有直接来源 |
| `facts` | 当前承接链路上可达的历史行动 |
| `sources` | 直接来源节点及其有效表达／约定 |
| `originalSources` | 表达／约定模式下当前节点的原始直接来源 |
| `currentExpression` | 当前有效表达 |
| `currentAgreement` | 当前有效约定 |
| `downstreamAgreement` | 本轮提交的向后约定处理意图 |
| `previousDraft` | 同一对话上一轮成功草稿 |

组装顺序：

1. `system = generationRulesFor(mode) + "\n当前服务端快照：" + JSON(snapshot)`；
2. 追加当前账号已确认的历史消息和未确认消息；
3. 追加本轮用户输入；
4. 总计不得超过 `AIContextLimit`；
5. 生成后解析 `{{image:N}}`，映射为 `asset:` 引用。

## 5. 对话与发布

- `/ai/chat` 每次都在同一对话中继续生成或修订草稿，不再做核验意图路由；
- 不存在 `/ai/verify`，也没有 `verificationStatus`；
- 用户确认草稿后即可发布，程序只校验格式、长度、版本和来源；
- AI 删除或改写内容应在对话中说明原因，用户可以继续解释，AI 据此重新生成。

## 6. 与行动／表达／约定的关系

- 行动：按图方向整理事实；AI 的编辑意见不是发布门槛。
- 表达：从可达行动中提供定义角度，用户选择和修改。
- 约定：把当前表达转成未来可判断的条件，用户确认后才形成约定。
- 图内容方向是写作方向，不是事实证据，也不是审批规则。
