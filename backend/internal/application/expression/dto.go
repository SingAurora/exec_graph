// Package expression 实现论文式表达（三前提 + 固定 AI 推理对话 + 引文网络）的核心用例。
package expression

import "time"

// CitationInput 表示作者勾选引用的一条既有表达及立场（支持同图与跨图引用）。
type CitationInput struct {
	SourceExpressionUUID string `json:"sourceExpressionUuid"`
	Stance               string `json:"stance"`
	Opinion              string `json:"opinion,omitempty"`
}

// GenerateInput 是发起或继续与平台固定 AI 推理对话的请求体。
type GenerateInput struct {
	GraphUUID        string          `json:"graphUuid"`
	ExpressionUUID   string          `json:"expressionUuid,omitempty"`
	ConversationUUID string          `json:"conversationUuid,omitempty"`
	RequestKey       string          `json:"requestKey"`
	ActionUUIDs      []string        `json:"actionUuids"`
	Citations        []CitationInput `json:"citations"`
	ProblemUUID      string          `json:"problemUuid,omitempty"`
	Message          string          `json:"message"`
}

// ToolTraceView 记录本轮 AI 主动执行的单次只读业务工具检索轨迹，供前端透明展示。
type ToolTraceView struct {
	Tool    string `json:"tool"`
	Label   string `json:"label"`
	Summary string `json:"summary"`
}

// SuggestedCitationView 表示 AI 检索发现并建议作者考虑引用的候选观点（须经作者点击确认才加入关联）。
type SuggestedCitationView struct {
	UUID       string `json:"uuid"`
	GraphUUID  string `json:"graphUuid"`
	GraphTitle string `json:"graphTitle,omitempty"`
	AuthorUUID string `json:"authorUuid"`
	AuthorName string `json:"authorName"`
	Title      string `json:"title"`
	Markdown   string `json:"markdown"`
	IsSelf     bool   `json:"isSelf"`
}

// GenerateResult 返回本轮 AI 推理对话回复与最新生成的最终表达候选。
type GenerateResult struct {
	ConversationUUID     string                  `json:"conversationUuid"`
	GenerationUUID       string                  `json:"generationUuid"`
	Model                string                  `json:"model"`
	Reply                string                  `json:"reply"`
	Title                string                  `json:"title"`
	Markdown             string                  `json:"markdown"`
	Messages             []MessageView           `json:"messages"`
	ActionUUIDs          []string                `json:"actionUuids"`
	Citations            []CitationInput         `json:"citations"`
	ProblemUUID          string                  `json:"problemUuid,omitempty"`
	ProblemRuleSatisfied bool                    `json:"problemRuleSatisfied"`
	ProblemRuleFeedback  string                  `json:"problemRuleFeedback,omitempty"`
	GraphPromptFeedback  string                  `json:"graphPromptFeedback,omitempty"`
	ToolTraces           []ToolTraceView         `json:"toolTraces,omitempty"`
	SuggestedActions     []EvidenceActionView    `json:"suggestedActions,omitempty"`
	SuggestedCitations   []SuggestedCitationView `json:"suggestedCitations,omitempty"`
}

// CreateInput 确认某次 AI 生成结果并发布新表达。
type CreateInput struct {
	GenerationUUID string `json:"generationUuid"`
}

// UpdateInput 确认某次 AI 继续对话生成结果并更新已有表达。
type UpdateInput struct {
	ExpressionUUID string `json:"expressionUuid"`
	GenerationUUID string `json:"generationUuid"`
	Version        uint32 `json:"version"`
}

// DeleteInput 删除作者本人的表达。
type DeleteInput struct {
	ExpressionUUID string `json:"expressionUuid"`
}

// DeleteResult 删除表达的响应结构。
type DeleteResult struct {
	Deleted bool `json:"deleted"`
}

// AuthorSummary 是表达或行动中的作者摘要。
type AuthorSummary struct {
	UUID   string `json:"uuid"`
	Name   string `json:"name"`
	Avatar string `json:"avatar"`
}

// ProblemTagSummary 表示表达挂接的问题摘要及核验结论。
type ProblemTagSummary struct {
	UUID                    string `json:"uuid"`
	Title                   string `json:"title"`
	RuleText                string `json:"ruleText,omitempty"`
	ReviewSummary           string `json:"reviewSummary,omitempty"`
	ReviewReasoningMarkdown string `json:"reviewReasoningMarkdown,omitempty"`
	ReviewModel             string `json:"reviewModel,omitempty"`
}

// EvidenceActionView 是表达依据的个人行动展示结构（已删除行动不返回）。
type EvidenceActionView struct {
	UUID      string `json:"uuid"`
	Code      string `json:"code,omitempty"`
	Title     string `json:"title"`
	Markdown  string `json:"markdown"`
	CreatedAt string `json:"createdAt"`
}

// CitationView 是表达引用或被引用的关系条目。
type CitationView struct {
	UUID                  string         `json:"uuid"`
	GraphUUID             string         `json:"graphUuid,omitempty"`
	GraphTitle            string         `json:"graphTitle,omitempty"`
	SourceGraphUUID       string         `json:"sourceGraphUuid,omitempty"`
	SourceGraphTitle      string         `json:"sourceGraphTitle,omitempty"`
	SourceExpressionUUID  string         `json:"sourceExpressionUuid"`
	SourceCode            string         `json:"sourceCode,omitempty"`
	SourceTitle           string         `json:"sourceTitle"`
	SourceMarkdownExcerpt string         `json:"sourceMarkdownExcerpt,omitempty"`
	SourceAuthor          *AuthorSummary `json:"sourceAuthor,omitempty"`
	TargetGraphUUID       string         `json:"targetGraphUuid,omitempty"`
	TargetGraphTitle      string         `json:"targetGraphTitle,omitempty"`
	TargetExpressionUUID  string         `json:"targetExpressionUuid"`
	TargetCode            string         `json:"targetCode,omitempty"`
	TargetTitle           string         `json:"targetTitle,omitempty"`
	TargetAuthor          *AuthorSummary `json:"targetAuthor,omitempty"`
	Stance                string         `json:"stance"`
	Opinion               string         `json:"opinion"`
	CreatedAt             string         `json:"createdAt"`
}

// MessageView 是表达推理对话中的单条消息。
type MessageView struct {
	UUID           string `json:"uuid"`
	SequenceNumber uint32 `json:"sequenceNumber"`
	Speaker        string `json:"speaker"`
	Body           string `json:"body"`
	CreatedAt      string `json:"createdAt"`
}

// ExpressionView 是列表中展示的表达摘要，突出最终观点文本与核心指标。
type ExpressionView struct {
	UUID          string             `json:"uuid"`
	Code          string             `json:"code,omitempty"`
	GraphUUID     string             `json:"graphUuid"`
	GraphTitle    string             `json:"graphTitle,omitempty"`
	AuthorUUID    string             `json:"authorUuid"`
	Author        *AuthorSummary     `json:"author,omitempty"`
	Title         string             `json:"title"`
	Markdown      string             `json:"markdown"`
	Model         string             `json:"model"`
	EvidenceCount int                `json:"evidenceCount"`
	CitationCount int                `json:"citationCount"`
	Problem       *ProblemTagSummary `json:"problem,omitempty"`
	MyTags        []string           `json:"myTags,omitempty"`
	Version       uint32             `json:"version"`
	CreatedAt     string             `json:"createdAt"`
	UpdatedAt     string             `json:"updatedAt"`
}

// SetTagsInput 设置当前登录用户对某篇观点的个人私有标签集合（全量覆盖）。
type SetTagsInput struct {
	ExpressionUUID string   `json:"expressionUuid"`
	Tags           []string `json:"tags"`
}

// ExpressionTagsView 返回某篇观点更新后的个人私有标签列表。
type ExpressionTagsView struct {
	ExpressionUUID string   `json:"expressionUuid"`
	Tags           []string `json:"tags"`
}

// TagSummaryView 表示当前用户在某张图或全局使用过的单个标签及命中观点数。
type TagSummaryView struct {
	Tag   string `json:"tag"`
	Count int64  `json:"count"`
}

// UserTagListView 返回当前用户在指定范围的标签统计（items）及账号全局常用标签建议（allTags）。
type UserTagListView struct {
	Items   []TagSummaryView `json:"items"`
	AllTags []string         `json:"allTags"`
}

// ExpressionDetailView 是表达详情页完整响应：默认突出最终文本，次级返回依据行动、引用与 AI 对话记录。
type ExpressionDetailView struct {
	ExpressionView
	ConversationUUID string               `json:"conversationUuid,omitempty"`
	EvidenceActions  []EvidenceActionView `json:"evidenceActions"`
	Citations        []CitationView       `json:"citations"`
	CitedBy          []CitationView       `json:"citedBy"`
	Messages         []MessageView        `json:"messages"`
}

// ExpressionPage 是分页表达列表。
type ExpressionPage struct {
	Items    []ExpressionView `json:"items"`
	Page     int              `json:"page"`
	PageSize int              `json:"pageSize"`
	Total    int64            `json:"total"`
	HasMore  bool             `json:"hasMore"`
}

// GraphNetworkView 是图详情「探索」引文画布数据：节点为表达，边为他人引用。
type GraphNetworkView struct {
	GraphUUID   string           `json:"graphUuid"`
	Expressions []ExpressionView `json:"expressions"`
	Citations   []CitationView   `json:"citations"`
}

// HighlightListView 是个人主页精选表达列表响应。
type HighlightListView struct {
	Items []ExpressionView `json:"items"`
}

// CitationPage 是分页引用记录列表响应（用于关注页「引用我的」）。
type CitationPage struct {
	Items    []CitationView `json:"items"`
	Page     int            `json:"page"`
	PageSize int            `json:"pageSize"`
	Total    int64          `json:"total"`
	HasMore  bool           `json:"hasMore"`
}

// GraphMeta 是生成或校验表达时所需的图元数据。
type GraphMeta struct {
	UUID             string
	Title            string
	Description      string
	ExpressionPrompt string
}

// ActionPremise 是送入固定 AI 推理的个人行动前提。
type ActionPremise struct {
	UUID       string
	AuthorUUID string
	Title      string
	Markdown   string
	CreatedAt  time.Time
}

// CitationPremise 是送入固定 AI 推理的被引用表达前提（支持同图与跨图引用）。
type CitationPremise struct {
	UUID       string
	GraphUUID  string
	GraphTitle string
	AuthorUUID string
	AuthorName string
	Title      string
	Markdown   string
	Stance     string
	Opinion    string
}

// ProblemPremise 是送入固定 AI 推理核验的同图问题前提。
type ProblemPremise struct {
	UUID      string
	GraphUUID string
	Title     string
	RuleText  string
}

// DraftResolveInput 封装草稿恢复所需校验的实时关联与会话指针。
type DraftResolveInput struct {
	GraphUUID        string
	ConversationUUID string
	GenerationUUID   string
	ProblemUUID      string
	ActionUUIDs      []string
	CitationUUIDs    []string
}

// DraftGenerationView 展示草稿关联的最新一轮成功 AI 生成结果。
type DraftGenerationView struct {
	UUID                 string `json:"uuid"`
	Model                string `json:"model"`
	Title                string `json:"title"`
	Markdown             string `json:"markdown"`
	ProblemUUID          string `json:"problemUuid,omitempty"`
	ProblemRuleSatisfied bool   `json:"problemRuleSatisfied"`
	ProblemRuleFeedback  string `json:"problemRuleFeedback,omitempty"`
	GraphPromptFeedback  string `json:"graphPromptFeedback,omitempty"`
}

// DraftCitationItemView 展示草稿引用的实时观点元数据（支持同图与跨图来源）。
type DraftCitationItemView struct {
	UUID       string `json:"uuid"`
	GraphUUID  string `json:"graphUuid,omitempty"`
	GraphTitle string `json:"graphTitle,omitempty"`
	AuthorUUID string `json:"authorUuid"`
	AuthorName string `json:"authorName"`
	Title      string `json:"title"`
	Markdown   string `json:"markdown"`
}

// DraftResolvedView 返回草稿指针对应的实时有效数据，已删除或无权的条目自动省略。
type DraftResolvedView struct {
	ConversationUUID string                  `json:"conversationUuid,omitempty"`
	Messages         []MessageView           `json:"messages"`
	Generation       *DraftGenerationView    `json:"generation,omitempty"`
	Problem          *ProblemTagSummary      `json:"problem,omitempty"`
	Actions          []EvidenceActionView    `json:"actions"`
	Citations        []DraftCitationItemView `json:"citations"`
}

// StoredMessage 是仓储中的对话消息。
type StoredMessage struct {
	UUID           string
	SequenceNumber uint32
	Speaker        string
	AuthorUUID     *string
	Body           string
	ConfirmedAt    *time.Time
	CreatedAt      time.Time
}

// StoredGeneration 是仓储中的单轮 AI 生成记录。
type StoredGeneration struct {
	UUID                 string
	ConversationUUID     string
	GraphUUID            string
	ExpressionUUID       *string
	RequestedByUUID      string
	RequestKey           string
	Status               string
	InputThroughSequence uint32
	ActionUUIDs          []string
	Citations            []CitationInput
	ProblemUUID          *string
	ProblemRuleSatisfied bool
	ProblemRuleFeedback  string
	GraphPromptFeedback  string
	Model                string
	GeneratedTitle       string
	GeneratedMarkdown    string
	ConfirmedAt          *time.Time
}

// StoredExpression 是仓储返回的表达持久化记录。
type StoredExpression struct {
	UUID             string
	Code             string
	GraphUUID        string
	GraphTitle       string
	AuthorUUID       string
	Author           *AuthorSummary
	Title            string
	Markdown         string
	Model            string
	ConversationUUID string
	EvidenceCount    int
	CitationCount    int
	Problem          *ProblemTagSummary
	Version          uint32
	CreatedAt        time.Time
	UpdatedAt        time.Time
}
