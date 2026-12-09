// Package problem 实现行动图下的问题发起、回答提交与可追溯 AI 演进评审。
package problem

import (
	"context"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/application/submission"
)

const (
	// CitationRuleCiteBest 要求后续回答引用当前最佳回答。
	CitationRuleCiteBest = "cite_best"
	// CitationRuleCiteLatest 要求后续回答引用最新一条有效回答。
	CitationRuleCiteLatest = "cite_latest"
	// CitationRuleOpen 允许自由选择或不引用图内已有表达。
	CitationRuleOpen = "open"

	// ReviewStatusAccepted 表示回答通过规则合规校验。
	ReviewStatusAccepted = "accepted"
	// ReviewStatusRejected 表示回答暂不满足问题文字规则。
	ReviewStatusRejected = "rejected"

	// FeedSortRecent 按最近演进时间排序。
	FeedSortRecent = "recent"
	// FeedSortAnswers 按有效回答数量排序。
	FeedSortAnswers = "answers"
	// FeedSortLatest 按最新发起时间排序。
	FeedSortLatest = "latest"
)

// ValidCitationRule 校验结构化引用规则枚举值。
func ValidCitationRule(rule string) bool {
	return rule == CitationRuleCiteBest || rule == CitationRuleCiteLatest || rule == CitationRuleOpen
}

// CreateInput 发起一个行动图下的问题。
type CreateInput struct {
	GraphID      string `json:"graphUuid"`
	Title        string `json:"title"`
	CitationRule string `json:"citationRule"`
	RuleText     string `json:"ruleText"`
}

// UpdateInput 允许问题发起人更新标题与演进规则。
type UpdateInput struct {
	ProblemID       string `json:"problemUuid"`
	ExpectedVersion uint32 `json:"expectedVersion"`
	Title           string `json:"title"`
	CitationRule    string `json:"citationRule"`
	RuleText        string `json:"ruleText"`
}

// SubmitAnswerInput 提交本图内含表达节点参加问题评审。
type SubmitAnswerInput struct {
	ProblemID string `json:"problemUuid"`
	NodeID    string `json:"nodeUuid"`
}

// CitationSummary 展示回答节点发出的表达引用与态度快照。
type CitationSummary struct {
	SourceNodeUUID   string                 `json:"sourceUuid"`
	SourceNodeCode   string                 `json:"sourceCode"`
	SourceNodeNumber uint32                 `json:"sourceNumber"`
	SourceAuthor     *catalogue.ProfileView `json:"sourceAuthor,omitempty"`
	Stance           string                 `json:"stance"`
	Opinion          string                 `json:"opinion"`
	Snapshot         string                 `json:"snapshot"`
}

// AnswerView 展示问题下的一条回答提交与 AI 评审推理链。
type AnswerView struct {
	UUID                    string                 `json:"uuid"`
	ProblemUUID             string                 `json:"problemUuid"`
	GraphUUID               string                 `json:"graphUuid"`
	NodeUUID                string                 `json:"nodeUuid"`
	NodeCode                string                 `json:"nodeCode"`
	NodeNumber              uint32                 `json:"nodeNumber"`
	AuthorUUID              string                 `json:"authorUuid"`
	Author                  *catalogue.ProfileView `json:"author,omitempty"`
	ExpressionTitle         string                 `json:"expressionTitle"`
	ExpressionSnapshot      string                 `json:"expressionSnapshot"`
	Citations               []CitationSummary      `json:"citations"`
	ReviewStatus            string                 `json:"reviewStatus"`
	ReviewSummary           string                 `json:"reviewSummary"`
	ReviewReasoningMarkdown string                 `json:"reviewReasoningMarkdown"`
	ReviewModel             string                 `json:"reviewModel"`
	ComparedBestAnswerUUID  string                 `json:"comparedBestAnswerUuid,omitempty"`
	BestGeneration          uint32                 `json:"bestGeneration"`
	IsCurrentBest           bool                   `json:"isCurrentBest"`
	CreatedAt               time.Time              `json:"createdAt"`
}

// ProblemView 展示问题元信息、当前最佳快照与下一跳必引节点提示。
type ProblemView struct {
	UUID                     string                 `json:"uuid"`
	GraphUUID                string                 `json:"graphUuid"`
	GraphTitle               string                 `json:"graphTitle,omitempty"`
	AuthorUUID               string                 `json:"authorUuid"`
	Author                   *catalogue.ProfileView `json:"author,omitempty"`
	Title                    string                 `json:"title"`
	CitationRule             string                 `json:"citationRule"`
	RuleText                 string                 `json:"ruleText"`
	BestAnswerUUID           string                 `json:"bestAnswerUuid,omitempty"`
	BestNodeUUID             string                 `json:"bestNodeUuid,omitempty"`
	BestGeneration           uint32                 `json:"bestGeneration"`
	AnswerCount              uint32                 `json:"answerCount"`
	Version                  uint32                 `json:"version"`
	RequiredCitationNodeUUID string                 `json:"requiredCitationNodeUuid,omitempty"`
	BestAnswer               *AnswerView            `json:"bestAnswer,omitempty"`
	LastActivityAt           time.Time              `json:"lastActivityAt"`
	CreatedAt                time.Time              `json:"createdAt"`
	UpdatedAt                time.Time              `json:"updatedAt"`
}

// ProblemPage 返回图下分页的问题列表。
type ProblemPage struct {
	Items    []ProblemView `json:"items"`
	Total    int64         `json:"total"`
	Page     int           `json:"page"`
	PageSize int           `json:"pageSize"`
	HasMore  bool          `json:"hasMore"`
}

// FollowedProblemView 是关注中的话题及其未读更新。
type FollowedProblemView struct {
	ProblemView
	UnreadAnswerCount int64  `json:"unreadAnswerCount"`
	BestUpdated       bool   `json:"bestUpdated"`
	RuleUpdated       bool   `json:"ruleUpdated"`
	LatestUpdateUUID  string `json:"latestUpdateUuid,omitempty"`
}

// FollowedProblemPage 是当前账号关注话题的一页。
type FollowedProblemPage struct {
	Items    []FollowedProblemView `json:"items"`
	Total    int64                 `json:"total"`
	Page     int                   `json:"page"`
	PageSize int                   `json:"pageSize"`
	HasMore  bool                  `json:"hasMore"`
}

// AnswerPage 返回问题下的合规回答演进列表及当前用户最近一次未通过的提示。
type AnswerPage struct {
	Items      []AnswerView `json:"items"`
	Total      int64        `json:"total"`
	Page       int          `json:"page"`
	PageSize   int          `json:"pageSize"`
	HasMore    bool         `json:"hasMore"`
	MyRejected *AnswerView  `json:"myRejected,omitempty"`
}

// CandidateNode 描述提交评审或作为擂主对照的节点事实与表达内容。
type CandidateNode struct {
	NodeID             string
	NodeCode           string
	NodeNumber         uint32
	AuthorID           string
	AuthorName         string
	ActionMarkdown     string
	ExpressionTitle    string
	ExpressionMarkdown string
}

// SubmissionCandidate 聚合评审所需的问题规则、必引约束目标与当前最佳对照。
type SubmissionCandidate struct {
	Problem          ProblemView
	BestNodeCode     string
	BestNode         *CandidateNode
	LatestNodeID     string
	LatestNodeCode   string
	Candidate        CandidateNode
	Citations        []CitationSummary
	HasBestOrInitial bool
}

// ReviewDecision 是 AI 评审的结构化结果。
type ReviewDecision struct {
	Compliant         bool   `json:"compliant"`
	BetterThanBest    bool   `json:"betterThanBest"`
	Summary           string `json:"summary"`
	ReasoningMarkdown string `json:"reasoningMarkdown"`
	Model             string `json:"-"`
}

// CreateRecord 是落库新问题的数据。
type CreateRecord struct {
	ID           string
	GraphID      string
	ActorID      string
	Title        string
	CitationRule string
	RuleText     string
	Now          time.Time
}

// UpdateRecord 是更新问题规则的数据。
type UpdateRecord struct {
	ProblemID       string
	ActorID         string
	ExpectedVersion uint32
	Title           string
	CitationRule    string
	RuleText        string
	Now             time.Time
}

// SaveAnswerRecord 是写入评审记录及刷新最佳状态的数据。
type SaveAnswerRecord struct {
	AnswerID               string
	ProblemID              string
	GraphID                string
	NodeID                 string
	ActorID                string
	ExpressionSnapshot     string
	ComparedBestAnswerUUID string
	Decision               ReviewDecision
	Now                    time.Time
}

// ReviewMessage 表示送入模型评审的一条角色消息。
type ReviewMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

// Reviewer 定义回答合规与擂台对比的 AI 评审端口。
type Reviewer interface {
	Model() string
	Review(ctx context.Context, candidate SubmissionCandidate) (ReviewDecision, error)
}

// Transaction 提供账号锁与问题写入事务。
type Transaction interface {
	submission.Log
	CheckGraphExists(graphID string) error
	CreateProblem(record CreateRecord) error
	UpdateProblem(record UpdateRecord) error
	ProblemView(problemID string) (ProblemView, error)
	LoadSubmissionCandidate(actorID, problemID, nodeID string) (SubmissionCandidate, error)
	CommitAnswer(record SaveAnswerRecord) (AnswerView, error)
}

// Store 定义问题域的只读列表与事务边界。
type Store interface {
	ListFollowed(context.Context, string, int, int) (FollowedProblemPage, error)
	ListProblems(ctx context.Context, graphID string, page, size int) (ProblemPage, error)
	ListFeed(ctx context.Context, keyword, sort string, page, size int) (ProblemPage, error)
	GetProblem(ctx context.Context, problemID string) (ProblemView, error)
	ListAnswers(ctx context.Context, problemID, viewerID string, page, size int) (AnswerPage, error)
	Within(ctx context.Context, actor identity.Actor, run func(Transaction) error) error
}
