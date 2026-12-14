package constants

import "time"

const (
	// AIPromptVersion 是允许确认发布的当前生成规则版本。
	AIPromptVersion = "action-evidence-v30"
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
	// AIMaxToolRounds 限制单轮对话最多执行的模型工具调用回合数。
	AIMaxToolRounds = 3
	// AIMaxToolCallsPerTurn 限制单轮对话最多执行的只读业务工具调用总次数。
	AIMaxToolCallsPerTurn = 6
	// AIMaxSuggestedRelations 限制单轮 AI 回复最多推荐的新增行动依据或引用观点条数。
	AIMaxSuggestedRelations = 3
	// AIPromptInlineMarkdownRunes 超过该字数的已选素材首轮仅给摘要，由 AI 按需调用详情工具读取全文。
	AIPromptInlineMarkdownRunes = 600
	// AIToolDetailMaxRunes 限制详情类只读工具单次返回的最大正文码点数。
	AIToolDetailMaxRunes = 3500
)

const (
	// NotificationPageSize 限制通知列表单页数量。
	NotificationPageSize = 20
)
