// Package constants 汇总跨用例使用的容量和超时。
package constants

import "time"

const (
	// IdempotencyRetention 是创建命令结果的最短保存时间。
	IdempotencyRetention = 24 * time.Hour
	// GraphTitleLimit 限制图名称字符数。
	GraphTitleLimit = 32
	// GraphDescriptionLimit 限制图简介字符数。
	GraphDescriptionLimit = 512
	// GraphEditorContributorLimit 是按行动贡献数量获得图资料编辑资格的人数。
	GraphEditorContributorLimit = 3
	// GraphPromptLimit 限制图级提示词字符数。
	GraphPromptLimit = 512
	// ContextGuideLimit 限制来源约定例外说明字符数。
	ContextGuideLimit = 4000
	// ProfileNameLimit 限制公开昵称的 Unicode 码点数；users.name 为 varchar(32)。
	ProfileNameLimit = 32
	// BiographyLimit 限制个人简介的 Unicode 码点数；512 个码点最多约 2 KB，低于 TEXT 的 65 KB。
	BiographyLimit = 512
	// HighlightLimit 限制精选表达数量。
	HighlightLimit = 5
	// DocumentLimit 限制表达、约定等文档的 Markdown 字符数。
	DocumentLimit = 100000
	// DirectSourceLimit 限制一次行动采用的直接来源数量。
	DirectSourceLimit = 50
	// ActionImageLimit 限制行动配图数量。
	ActionImageLimit = 12
	// ImageAltLimit 限制行动图片备注字符数。
	ImageAltLimit = 30
	// ImageIssueReasonLimit 限制无效图片原因说明字符数。
	ImageIssueReasonLimit = 500
	// ActionTitleLimit 限制内部行动标题的存储字符数；行动标题不对外展示。
	ActionTitleLimit = 200
	// ExpressionStanceOpinionLimit 限制表达下方轻表态说明的 Unicode 码点数。
	ExpressionStanceOpinionLimit = 256
	// SelfCitationFixedOpinion 是引用本人既有观点时的固定理由文案（立场固定为 adopt）。
	SelfCitationFixedOpinion = "延续本人既有观点"
	// ExpressionTitleLimit 限制表达标题的 Unicode 码点数。
	ExpressionTitleLimit = 32
	// ActionContentLimit 限制行动正文 Markdown 的 Unicode 码点数。
	ActionContentLimit = 4096
	// ProblemTitleLimit 限制问题标题的 Unicode 码点数。
	ProblemTitleLimit = 64
	// ProblemRuleLimit 限制问题文字规则的 Unicode 码点数。
	ProblemRuleLimit = 2048
	// ProblemPageSize 限制图下问题列表单页条数。
	ProblemPageSize = 20
	// ProblemAnswerPageSize 限制问题回答演进列表单页条数。
	ProblemAnswerPageSize = 30
	// MaxPageSize 限制列表分页单页最大条数。
	MaxPageSize = 50
	// ExpressionMaxTitleRunes 限制论文式表达标题的 Unicode 码点数。
	ExpressionMaxTitleRunes = 64
	// ExpressionMaxMarkdownRunes 限制论文式表达正文 Markdown 的 Unicode 码点数。
	ExpressionMaxMarkdownRunes = 16384
	// ExpressionChatMessageLimit 限制写观点 AI 对话单条用户输入的 Unicode 码点数。
	ExpressionChatMessageLimit = 4000
	// ExpressionMaxEvidenceActions 限制单条观点关联的个人行动依据数量。
	ExpressionMaxEvidenceActions = 10
	// ExpressionMaxCitations 限制单条观点引用的观点数量。
	ExpressionMaxCitations = 10
	// PersonalActionTitleLimit 限制个人行动标题的 Unicode 码点数，与观点和问题标题保持一致。
	PersonalActionTitleLimit = 64
	// PersonalActionMarkdownLimit 限制个人行动正文 Markdown 的 Unicode 码点数。
	PersonalActionMarkdownLimit = 8192
	// PersonalActionImageLimit 限制单条个人行动附带图片数量。
	PersonalActionImageLimit = 9
	// UserSkillNameLimit 限制个人 Skill 名称的 Unicode 码点数。
	UserSkillNameLimit = 64
	// UserSkillSummaryLimit 限制个人 Skill 简介的 Unicode 码点数。
	UserSkillSummaryLimit = 256
	// UserSkillContentLimit 限制个人 Skill 正文内容的 Unicode 码点数。
	UserSkillContentLimit = 32768
	// ActionMaxSkills 限制单条行动最多关联的 Skill 数量。
	ActionMaxSkills = 8
	// DependencyTimeout 限制启动探测和数据库连接等待。
	DependencyTimeout = 5 * time.Second
	// HTTPHeaderTimeout 限制请求头等待。
	HTTPHeaderTimeout = 5 * time.Second
	// HTTPRequestTimeout 限制普通业务请求读取。
	HTTPRequestTimeout = 30 * time.Second
	// ShutdownTimeout 限制退出等待。
	ShutdownTimeout = 10 * time.Second
	// MaxJSONBytes 限制单次 JSON 请求容量。
	MaxJSONBytes = 1 << 20
	// MCPUploadTicketTTL 限制 MCP 图片直传短效凭证的有效期。
	MCPUploadTicketTTL = 10 * time.Minute
	// LatestSchemaVersion 是当前应用要求的迁移版本。
	LatestSchemaVersion uint64 = 49
)
