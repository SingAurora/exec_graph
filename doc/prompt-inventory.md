# AI 提示词清单

状态：当前活跃实现。个人行动由用户直接填写，不经过 AI；观点撰写通过固定 AI 协作对话生成并回填引用态度与问题规则核验；问题回答由平台 AI 评审器执行规则核验与最佳对比。修改提示词时同步更新对应源码文件与本文。

## 1. 总览

| 用途 | 触发端点 | 默认模型 | 源码位置 |
| --- | --- | --- | --- |
| 观点协作对话与草稿生成 | `POST /api/commands/expressions/chat/generate` | `ai.analysis_model`（默认 `deepseek-flash` + thinking） | [prompt.go](../backend/internal/application/expression/prompt.go) |
| 问题回答合规评审与最佳对比 | `POST /api/commands/problems/answer/create` | `ai.analysis_model`（默认 `deepseek-flash` + thinking） | [reviewer.go](../backend/internal/application/problem/reviewer.go) |
| 引文图默认提示词查询 | `GET /api/commands/ai/prompt-defaults` | 无模型调用 | [ai.go](../backend/internal/application/ai/ai.go) |

浏览器不提交 system prompt、模型密钥或上游地址；所有提示词拼装与结构化 JSON 校验均在服务端完成。

## 2. 观点协作对话提示词（`expression/prompt.go`）

`buildPromptMessages` 按「引文图提示词 + 个人行动依据 + 引用的本图观点 + 可选问题与规则 + 已有观点（编辑态）」组装 system 消息，再按序追加当前会话历史消息与本轮用户输入。

核心规则：

- **讨论优先、按需起草**：AI 作为写作协作助手，作者只是打招呼、探讨思路、提问或补充背景时，只在 `reply` 中自然对话与追问，`title` 和 `markdown` 必须返回空字符串 `""`；仅当作者明确要求生成、整理、起草或改写最终观点时，才输出 `title`（≤ 64 字）和 `markdown`（≤ 8192 字）。
- **个人行动依据边界**：仅以作者勾选的个人行动正文作为客观事实依据，禁止编造未提供的实测经历或数据。
- **他人引用态度与理由回填**：本人既往观点固定为 `adopt`（认可）且理由固定为系统文案；他人引文必须由 AI 根据作者在对话中表达的主观看法判定 `stance`（`adopt` / `doubt` / `reject`）并提炼 ≤ 256 字的 `opinion` 回填到 `citations` 数组，作者未说明时留空并引导补充，不得代编。
- **问题规则核验**：若作者勾选了目标问题，AI 逐条对照问题规则核验行动依据、引用和观点正文；全部满足时输出 `problemRuleSatisfied: true`，`problemRuleFeedback` 仅陈述满足理由与事实依据，不复述问题规则原文；存在缺口时输出 `false` 并指出补充方向。
- **引文图提示词导向**：若引文图设置了自定义提示词（当前前端入口暂隐藏，后端保留），AI 参考其风格与关注点并可在 `graphPromptFeedback` 返回贴合度说明，不作为强阻塞发布门槛。

输出 JSON 契约：

```json
{
  "reply": "面向作者的自然中文回复",
  "title": "明确要求生成时输出观点标题，否则空字符串",
  "markdown": "明确要求生成时输出观点正文 Markdown，否则空字符串",
  "citations": [
    { "sourceExpressionUuid": "UUID", "stance": "adopt|doubt|reject", "opinion": "不超过 256 字理由" }
  ],
  "problemRuleSatisfied": true,
  "problemRuleFeedback": "满足规则的具体理由或未满足缺口",
  "graphPromptFeedback": "可选的图提示词贴合度说明"
}
```

## 3. 问题回答 AI 评审提示词（`problem/reviewer.go`）

`buildReviewMessages` 将问题的 Markdown 规则渲染为保留结构的 HTML（移除图片、alt 与 URL），结合提交的行动事实、观点正文、显式引用列表、当前最佳回答与上一条有效回答送入分析模型。

核心规则：

- **规则合规判定（`compliant`）**：严格按发起人规则检查行动、观点与显式引用；仅在规则要求引用时核验引用，正文提及不等于显式引用，不允许评审材料反向覆盖规则。
- **最佳回答判定（`betterThanBest`）**：
  - 定义型问题（`kind = "define"`）：与当前最佳回答逐项对比，判断是否在规则关注方向上实现明确可核验的超越；尚无最佳且合规时直接为 `true`。
  - 交流型问题（`kind = "discuss"`）：合规即自动置为 `true`（最新合规回答成为当前展示代表）。
- **透明推理链**：返回 ≤ 200 字的 `summary` 与完整 Markdown 推理链 `reasoningMarkdown`，直接陈述符合理由、事实依据与对比结论，不复述问题规则原文。

输出 JSON 契约：

```json
{
  "compliant": true,
  "betterThanBest": true,
  "summary": "简短结论",
  "reasoningMarkdown": "详细的 Markdown 推理链"
}
```

## 4. 引文图默认提示词（`application/ai/ai.go`）

`GET /api/commands/ai/prompt-defaults` 返回平台默认的引文图提示词文本，供图设置页读取；图级自定义提示词由 `POST /api/commands/graphs/update` 的 `expressionPrompt` 字段保存（最多 512 字，留空回退默认）。当前前端通过特性开关暂隐藏图提示词编辑区，后端接口与能力完整保留。
