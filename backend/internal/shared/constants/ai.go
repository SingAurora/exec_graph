package constants

import "time"

const (
	// AIPromptVersion 是允许确认发布的当前生成规则版本。
	AIPromptVersion = "action-evidence-v23"
	// AIInputLimit 限制单轮用户输入总字符数和简短回复字符数。
	AIInputLimit = 10000
	// AIUserMessageLimit 限制单条用户消息字符数。
	AIUserMessageLimit = 1000
	// AIMessageBatchLimit 限制一次整理最多提交的用户消息数。
	AIMessageBatchLimit = 50
	// AIContextLimit 限制服务端组装后的总上下文字符数。
	AIContextLimit = 150000
	// AITimeout 限制单次模型调用。
	AITimeout = 60 * time.Second
	// AIPendingTimeout 是进程中断后自动释放对话生成占用的时间。
	AIPendingTimeout = 2 * time.Minute
	// AIRequestTimeout 包括上下文事务、模型调用和输出保存。
	AIRequestTimeout = 100 * time.Second
	// AIOutputTokens 限制单轮生成成本。
	AIOutputTokens = 8192
)

const (
	// CommentBodyLimit 限制单条表达评论的 Unicode 码点数。
	CommentBodyLimit = 500
	// CommentPageSize 限制评论列表单页数量。
	CommentPageSize = 20
	// CommentRateLimit 是单用户一分钟内最多评论数。
	CommentRateLimit = 5
)

const (
	// NotificationPageSize 限制通知列表单页数量。
	NotificationPageSize = 20
)
