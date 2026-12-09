package notification

import (
	"context"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/catalogue"
)

const (
	// ProblemAnswerAccepted 是已关注话题新增有效回答的通知类型。
	ProblemAnswerAccepted = "problem_answer_accepted"
	// ProblemRuleUpdated 是已关注话题修改规则的通知类型。
	ProblemRuleUpdated = "problem_rule_updated"
)

// ReadProblemInput 指定已看到的最后一条话题更新。
type ReadProblemInput struct {
	ProblemUUID             string `json:"problemUuid"`
	ThroughNotificationUUID string `json:"throughNotificationUuid"`
}

// View 是关注通知的公开结构。
type View struct {
	UUID                  string                 `json:"uuid"`
	Type                  string                 `json:"type"`
	Read                  bool                   `json:"read"`
	Actor                 *catalogue.ProfileView `json:"actor,omitempty"`
	GraphUUID             string                 `json:"graphUuid"`
	NodeUUID              string                 `json:"nodeUuid,omitempty"`
	ExpressionVersionUUID string                 `json:"expressionVersionUuid,omitempty"`
	SourceNodeUUID        string                 `json:"sourceNodeUuid,omitempty"`
	ProblemUUID           string                 `json:"problemUuid,omitempty"`
	Title                 string                 `json:"title"`
	Excerpt               string                 `json:"excerpt"`
	CreatedAt             time.Time              `json:"createdAt"`
}

// Page 是通知列表的一页。
type Page struct {
	Items                 []View `json:"items"`
	Total                 int64  `json:"total"`
	UnreadCount           int64  `json:"unreadCount"`
	UnreadExpressionCount int64  `json:"unreadExpressionCount"`
	UnreadCitationCount   int64  `json:"unreadCitationCount"`
	Page                  int    `json:"page"`
	PageSize              int    `json:"pageSize"`
}

// SetInput 设置单条通知的已读状态。
type SetInput struct {
	NotificationUUID string `json:"notificationUuid"`
	Read             bool   `json:"read"`
}

// ReadAllInput 指定要整体标记已读的通知类型。
type ReadAllInput struct {
	Type string `json:"type"`
}

// Store 提供通知读取和已读写入。
type Store interface {
	List(context.Context, string, string, int, int) (Page, error)
	SetRead(context.Context, string, string, bool) error
	ReadAll(context.Context, string, string) error
	ReadProblem(context.Context, string, ReadProblemInput) error
}
