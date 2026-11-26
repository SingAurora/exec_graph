# AI 提示词清单

状态：2026-11-24 当前实现。AI 按默认提示词整理行动、解释行动与引用表达的关系、定义约定判定关系；不再有独立的内容核验或发布门槛。修改生成规则时同步 [rules.go](../backend/internal/application/generation/rules.go) 和本文。

## 1. 总览

| 层级 | 当前内容 | 位置 |
| --- | --- | --- |
| 生成规则 | 公共约束 + 按模式选择的生成规则 | `generationRulesFor(mode)`，[rules.go](../backend/internal/application/generation/rules.go) |
| 默认提示词 | 行动说明、表达关系和约定判定三份默认规则 | `GET /api/commands/ai/prompt-defaults`，[prompt_defaults.go](../backend/internal/application/generation/prompt_defaults.go) |
| 对话与来源背景 | 历史消息、可达事实、直接来源、有效表达／约定 | `contextSnapshot`，[prompt.go](../backend/internal/application/generation/prompt.go) |
| 程序校验 | JSON、必填字段、长度、UUID、图片格式 | generation / action 用例 |

真实生成走 `POST /api/commands/ai/generate`，对话修订走 `POST /api/commands/ai/chat`。浏览器不提交 system prompt、模型密钥或上游地址。

## 2. 默认提示词

图设置中的“图提示词”可编辑，每份最多 512 字，留空时使用平台默认。三份提示词分别负责不同环节：

- **行动提示词**：把用户提供的经历按行动说明方式转换成事实记录，不生成攻略、建议或人格评价；
- **表达提示词**：说明一串行动和引用表达之间的关系，解释“我在意什么、我如何理解自己”，不是行动摘要或普遍建议；
- **约定提示词**：定义来源表达和回应表达之间满足什么关系才算符合、什么情况算不符合或无法判断。

`GET /api/commands/ai/prompt-defaults` 返回这三份默认文本；图级覆盖值随 `/graphs/update` 保存，并在生成时追加到当前模式规则之后。JSON 输出契约和发布校验固定留在服务端，图级提示词不能覆盖它们，也不能把约定变成愿望或不可判断的口号。

## 3. 生成系统提示词


生成提示词按模式拆分，由 `generationRulesFor(mode)` 选择，每次只携带当前模式需要的规则。提示词版本为 `action-evidence-v28`。

| 常量 | 作用 |
| --- | --- |
| `generationCommonRules` | 数据边界、来源边界、事实/主观边界、行动回顾语义、reply |
| `actionRules` | 行动说明、回顾语义、正文、来源 reviews、图片 |
| `expressionRules` | 表达关系、依据边界、范围、标题（最多 32 字） |
| `agreementRules` | 约定判定关系、符合/不符合边界、条件可判断 |

## 4. 服务端快照字段

字段定义在 [prompt.go](../backend/internal/application/generation/prompt.go)：

| 字段 | 含义 |
| --- | --- |
| `mode` | `action`、`expression`、`agreement` |
| `actorUuid` | 当前操作者；只整理此人的报告和行动 |
| `nodeUuid` | 表达／约定模式下的当前节点 |
| `reports` | 同一账号在本对话中的用户消息和本轮输入 |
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

- 行动：按行动提示词整理事实；AI 的编辑意见不是发布门槛。
- 表达：说明行动链和引用表达的关系，用户选择和修改；不把个人理解写成普遍结论。
- 约定：定义来源表达和回应表达之间的判定关系，用户确认后才形成约定。
- 默认提示词是生成和判定规则，不是事实证据，也不是审批规则。
