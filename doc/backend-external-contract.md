# 认证、图片与平台 AI 接入契约

路径均以 `/api/commands` 开头。除图片文件读取外，响应使用 `{code, msg, data}`；未知 JSON 字段拒绝接收。资源身份为 UUID，客户端不传数据库自增 ID。业务发布规则见 [写入契约](backend-write-contract.md)。

## 邮件认证

| 方法／路径 | 请求 JSON | 成功 data |
| --- | --- | --- |
| POST `/auth/code-send` | `{purpose, email}` | `{expiresIn, retryAfter}`，单位秒 |
| POST `/auth/register` | `{email, code, password, name}` | 与登录相同的会话资料和 token |
| POST `/auth/password-reset` | `{email, code, password}` | `null`，撤销当前 token 的服务端会话 |
| POST `/auth/password-change` | `{currentPassword, password, code}` | 空对象，撤销当前 token 的服务端会话 |
| POST `/auth/email-change` | `{currentPassword, email, code}` | 空对象，撤销当前 token 的服务端会话 |

`purpose` 为 `register`、`reset-password`、`change-password` 或 `change-email`。后两项发送和提交均需要 token；修改密码向当前绑定邮箱发送，修改邮箱向新邮箱发送。注册、找回密码和登录不要求先有会话。

资料更新的 `locationCode` 为可空的中国大陆区县行政区划代码。服务端只接受内置行政区划中的六位区县代码，返回的 `AccountView` 和公开资料会同时提供 `location` 的省、市、区县名称；`null` 表示未设置。

验证码为随机六位数字，默认十分钟有效，Redis 只存摘要；绑定用途、邮箱以及必要的账号身份。五次错误后失效，正确验证码原子消费一次。同用途同邮箱每分钟一封，同 IP 每小时最多二十封。发送失败撤销验证码，不返回验证码或上游凭据。邮件 SDK 接受请求不等于确认收件箱送达。

昵称去除首尾空白后为 1～32 个 Unicode 码点，拒绝换行、控制字符和不可见格式字符；注册与资料编辑共用规则。个人简介去除首尾空白后最多 512 个 Unicode 码点，包含 Markdown 与图片网址；内部换行不计入额外限制。邮箱去除首尾空白、转小写后最多 64 个 UTF-8 字节。

新密码为 8～32 位，只允许英文、数字和可见普通符号，不允许空格、中文、表情、控制字符或不可见格式字符。密码不做 trim、大小写转换或 Unicode 规范化，非法输入报错而不静默修改。登录及修改凭据时的当前密码仍原样验证，不追溯应用新密码的字符限制。

当前 demo 阶段密码以明文保存在 `user_credentials.password`，仅用于未上线演示，禁止部署到生产环境。普通注册不能设置测试号标记。重置密码、修改密码或邮箱在事务内递增认证版本，撤销该账号全部旧会话；成功后需要重新登录。Redis 验证码消费和 MySQL 写入不是分布式事务：消费后数据库失败时需要重新获取验证码。

## 图片上传与未保存回收

- POST `/media/upload`：token，`multipart/form-data` 的 `file` 字段，单张 JPEG／PNG／WebP。校验实际文件内容而非仅扩展名，最大 8 MiB、两千万像素。
- 返回 `{assetUuid, url, mimeType, byteSize, width, height, retainUntil}`。浏览器只向业务提交 `assetUuid`；对象键及存储凭据不公开。
- POST `/media/retain`：token，JSON `{assetUuids: UUID[]}`，返回 `{assetUuids, retainUntil}`。只续期本人已就绪图片；空数组不续期任何文件。
- GET `/media/file?assetUuid=UUID`：未保存图片只允许上传者读取；存在公开业务引用后可匿名读取。成功返回图片二进制，失败仍返回标准 JSON 错误。
  - **读取防刷与缓存**：端点校验 `Referer`（允许空 Referer、同站与配置白名单站点，外站盗链返回 `403`）；按客户端 IP 通过 Redis 限制读取频次（默认每分钟 120 次、每小时 1500 次，超限返回 `429` 与 `Retry-After`）；已发布公开图片返回 `ETag`（`variant=preview` 使用独立变体指纹）与 `Cache-Control: public, max-age=31536000, immutable`（命中 `If-None-Match` 直接返回 `304`，不穿透读取对象存储），未发布草稿图返回 `private, max-age=3600, immutable`；对象存储层内置 `64 MiB` 热图 LRU 内存缓存（单图上限 `4 MiB`）与同对象键并发回源合并，删除对象时同步驱逐缓存。

上传先登记 pending，事务外上传对象，再标记 ready。新文件保留一天；草稿显式续期后保留七天，前端恢复草稿时续期，打开期间每十二小时再续期。资料图片在保存时上传；个人行动配图上传后将资产 UUID 随内容自动同步到云端草稿，单条行动最多 9 张。清除草稿或关闭页面不会立即删除远端对象。

API 启动时以及每小时扫描最多一百个过期候选，管理命令 `go run ./cmd/manage prune-media` 可补充执行。回收在资产锁内重查资料、图、行动及历史文档引用，先认领再删除对象；对象删除失败五分钟后重试。逻辑删除图和历史引用仍保守保护图片。清理只处理本站专用 `storage.media_prefix`，不删除旧项目目录及内嵌演示资源；过期回收不是浏览器即时删除请求。

## 平台 AI 协作对话与评审

个人行动由 `POST /actions/create` 与 `POST /actions/update` 直接写入，不经过 AI。平台 AI 目前用于两个明确业务闭环：

1. **观点写作协作对话（`POST /expressions/chat/generate`）**
2. **问题回答合规评审与最佳对比（`POST /problems/answer/create`）**

### 观点写作协作对话

`POST /expressions/chat/generate`：需要 Bearer token，请求体携带 UUID 格式的 `requestKey` 做幂等防重：

```ts
type GenerateInput = {
  graphUuid: string
  expressionUuid?: string
  conversationUuid?: string
  requestKey: string
  actionUuids: string[]
  citations: { sourceExpressionUuid: string; opinion?: string }[]
  problemUuid?: string
  message: string
}
```

- 服务端根据当前引文图提示词、勾选的个人行动依据、引用的既有观点（含本人自引固定说明与他人待提炼引文）、可选问题规则及会话历史组装提示词；浏览器不能提交 system prompt、平台 key 或上游地址。
- 首次或续轮请求在账号锁内校验限额并登记，事务外调用平台模型（默认 `ai.analysis_model` = `deepseek-flash` 并开启 thinking），返回结构化 JSON 后短事务落库并回传 `GenerateResult`：

```ts
type GenerateResult = {
  conversationUuid: string
  generationUuid: string
  model: string
  reply: string
  title: string
  markdown: string
  messages: { uuid: string; sequenceNumber: number; speaker: string; body: string; createdAt: string }[]
  actionUuids: string[]
  citations: { sourceExpressionUuid: string; opinion?: string }[]
  problemUuid?: string
  problemRuleSatisfied: boolean
  problemRuleFeedback?: string
  graphPromptFeedback?: string
}
```

- **讨论优先原则**：作者仅在打招呼、聊思路或追问时，模型只在 `reply` 回复对话，`title` 与 `markdown` 为空字符串，不擅自代写；仅当作者明确要求生成、整理或改写最终观点时才产出草稿。
- **未发布隔离与草稿恢复**：生成结果在调用 `POST /expressions/create` 或 `POST /expressions/update` 前仍处于草稿态；客户端通过云端草稿（`drafts/*`）保存工作区指针，重新打开页面时通过 `GET /expressions/draft/getInfo` 从服务端实时还原对话历史、最新候选草稿与仍有效的关联。
- **超时边界**：单次模型调用与前端超时均遵循 `internal/shared/constants` 与前端客户端配置（前端 AI 请求 110 秒）；主动取消不代表已受理的服务端写入被撤销。

### 问题回答 AI 评审

`POST /problems/answer/create` 在提交观点回应问题时调用平台分析模型（`application/problem/reviewer.go`），核验行动事实、观点正文与显式引用是否符合问题 Markdown 规则，完整保存 `reviewSummary`、`reviewReasoningMarkdown` 与模型名。提示词细节见 [AI 提示词清单](prompt-inventory.md)。

## 账号限流与用量配额

配置项位于后端 `limits`，各账号独立统计，测试号同样受限。省略字段使用下列默认值，显式配置必须为正整数，不接受零、负数、小数、文本或 YAML 别名；修改配置后重启 API 生效。

| 配置 | 默认值 | 口径 |
| --- | --- | --- |
| `limits.ai.daily_requests` | 100 | UTC 自然日受理的生成尝试 |
| `limits.ai.minute_requests` | 10 | 滚动一分钟受理的生成尝试 |
| `limits.ai.concurrent_requests` | 2 | 尚未结束、登记未超过两分钟的 pending |
| `limits.media.daily_requests` | 100 | UTC 自然日受理的图片上传 |
| `limits.media.minute_requests` | 20 | 滚动一分钟受理的图片上传 |
| `limits.media.storage_bytes` | 536870912（512 MiB） | 账号受管上传中尚未确认删除的字节总数 |

每日计数在 UTC 00:00（北京时间 08:00）切换；滚动频率窗口包含起始时刻。读取用量、检查领域规则和登记新请求在同一账号数据库事务内执行，多实例共享限额；模型或对象存储网络调用在事务外。

已受理后失败、取消或响应丢失仍计入次数，因为外部服务可能已消耗资源。被拒绝的请求不登记生成、消息或资产，也不调用外部服务。AI 同键同输入先读取原结果，不再消费次数；即使额度已用完仍可读取 pending、成功或失败结果，同键不同输入仍返回 409。确认发布及结果查询不新增生成次数。

图片 pending、上传失败及回收认领中的对象仍占容量，云端删除成功且数据库标记 deleted 后才释放；删除不返还当天上传次数。草稿续期不增加次数或容量。只计有生命周期登记的真实上传，导入的演示资源不占额度。容量不足时，界面删除草稿图片不会立即释放空间，须等待现有回收机制完成。

超限统一返回 HTTP 429、`code: 10006`、中文原因和 `data: null`，前端沿用现有错误显示并保留草稿。此配额限制账号受理次数和存储容量，不是按 token 结算的账单，也未设置整个平台的费用预算。

## 前端与部署边界

前端只连接真实后端，Vite 开发服务器固定将 `/api` 转发到 `http://127.0.0.1:8080`。密钥保存在被 Git 忽略的服务端配置或 `DEEPSEEK_API_KEY` 环境变量中，没有个人 key 配置，也不注入前端构建。服务端 AI 配置使用 `ai.analysis_model` 生成表达；未设置时使用 `deepseek-flash` 并开启 thinking。旧配置中的 `ai.draft_model` 和 `ai.model` 不再参与行动或引用创建，只作为兼容配置保留。

登录、退出、账户安全成功及统一 401 边界清理旧账号查询；保留活跃会话查询订阅。网络／数据库错误不能被视为匿名或退回模拟数据。真实响应 ID 为 UUID；不再接受或返回旧短 ID、`legacyId` 或别名映射。

当前目录和图上下文仍整体读取，尚未实现远端分页。账号配额不代表已经完成全平台费用控制、容量规划或生产验收。
