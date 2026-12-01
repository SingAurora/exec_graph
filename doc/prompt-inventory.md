# AI 提示词清单

状态：2026-11-30 当前实现。行动和引用由用户直接填写；只有表达使用 AI。AI 解释当前分支本人行动与引用表达的关系，不再整理行动或判定引用。修改生成规则时同步 [rules.go](../backend/internal/application/generation/rules.go) 和本文。

## 1. 总览

| 层级 | 当前内容 | 位置 |
| --- | --- | --- |
| 生成规则 | 公共约束 + 表达生成规则 | `generationRulesFor(mode)`，[rules.go](../backend/internal/application/generation/rules.go) |
| 默认提示词 | 表达关系一份默认规则 | `GET /api/commands/ai/prompt-defaults`，[prompt_defaults.go](../backend/internal/application/generation/prompt_defaults.go) |
| 对话与来源背景 | 历史消息、可达事实、直接引用、有效表达 | `contextSnapshot`，[prompt.go](../backend/internal/application/generation/prompt.go) |
| 程序校验 | JSON、必填字段、长度、UUID、引用态度 | generation / action 用例 |

真实生成走 `POST /api/commands/ai/generate`，对话修订走 `POST /api/commands/ai/chat`。浏览器不提交 system prompt、模型密钥或上游地址。

## 2. 默认提示词

图设置中的“表达提示词”可编辑，最多 512 字，留空时使用平台默认。它负责：

- **表达提示词**：说明一串行动和引用表达之间的关系，解释“我在意什么、我如何理解自己”，不是行动摘要或普遍建议。

`GET /api/commands/ai/prompt-defaults` 返回这份默认文本；图级覆盖值随 `/graphs/update` 保存，并在生成时追加到当前模式规则之后。JSON 输出契约和发布校验固定留在服务端，图级提示词不能覆盖它们。

## 3. 生成系统提示词

生成提示词按模式拆分，由 `generationRulesFor(mode)` 选择，每次只携带当前模式需要的规则。提示词版本为 `action-evidence-v30`。

| 常量 | 作用 |
| --- | --- |
| `generationCommonRules` | 数据边界、来源边界、事实/主观边界、行动回顾语义、reply |
| `expressionRules` | 表达关系、依据边界、范围、标题（最多 32 字） |

## 4. 服务端快照字段

字段定义在 [prompt.go](../backend/internal/application/generation/prompt.go)：

| 字段 | 含义 |
| --- | --- |
| `mode` | `expression` |
| `actorUuid` | 当前操作者；只整理此人的报告和行动 |
| `nodeUuid` | 表达模式下的当前节点 |
| `reports` | 同一账号在本对话中的用户消息和本轮输入 |
| `images` | 本轮上传图片的 ref 和用户备注 |
| `hasParent` | 表达生成固定为 false |
| `facts` | 当前引用链路可达的历史行动 |
| `sources` | 直接引用表达的态度、观点和快照 |
| `originalSources` | 表达模式下当前节点的原始直接引用 |
| `currentExpression` | 当前有效表达 |
| `previousDraft` | 同一对话上一轮成功草稿 |

组装顺序：

1. `system = generationRulesFor(mode) + "\n当前服务端快照：" + JSON(snapshot)`；
2. 追加当前账号已确认的历史消息和未确认消息；
3. 追加本轮用户输入；
4. 总计不得超过 `AIContextLimit`；
5. 生成后解析 `{{image:N}}`，映射为 `asset:` 引用。

## 5. 对话与发布

- `/ai/chat` 每次都在同一对话中继续生成或修订草稿，不做核验意图路由；
- 不存在 `/ai/verify`，也没有 `verificationStatus`；
- 用户确认草稿后即可发布，程序只校验格式、长度、版本和引用；
- AI 删除或改写内容应在对话中说明原因，用户可以继续解释，AI 据此重新生成。

## 6. 与行动／表达／引用的关系

- 行动：由用户直接填写，不经过 AI；行动非空即可发布。
- 表达：经由作者与 AI 对话，从行动链和引用关系中推理出来，用于定义“什么是什么”与作者在意的点；不把个人理解写成普遍结论。确认后的推理对话会随表达公开记录，供他人查看并判断是否相信。
- 引用：一般情况下不会引用他人，引用用于带着真实行动与他人建立联结；态度为认可（`adopt`，默认）、质疑（`doubt`）和反对（`reject`），后两者必须由用户显式给出观点。引用保存来源版本和表达快照，不随来源后来修改而回溯。
- 默认提示词是生成规则，不是事实证据，也不是审批规则。
