// Package action 实现行动发布及终点表达、约定的版本化确认。
package action

import (
	"context"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/application/submission"
)

// DocumentUpdate 显式区分继承、非空更新及主动清空。
type DocumentUpdate struct {
	Mode     string  `json:"mode"`
	Title    string  `json:"title,omitempty"`
	Markdown *string `json:"markdown,omitempty"`
}

// SourceVersion 固定用户确认时看到的直接来源版本。
type SourceVersion struct {
	NodeID  string `json:"nodeUuid"`
	Version uint32 `json:"version"`
}

// CitationStance 是引用一个来源 Action 时的态度；缺省 adopt。
type CitationStance struct {
	SourceID string  `json:"sourceUuid"`
	Stance   string  `json:"stance,omitempty"`
	Reason   *string `json:"reason,omitempty"`
}

// ImageInput 只引用当前用户的站内已就绪图片。
type ImageInput struct {
	AssetID string `json:"assetUuid"`
	Alt     string `json:"alt"`
}

// CreateActionInput 只确认服务器生成结果，不接收浏览器伪造的事实或对话。
type CreateActionInput struct {
	GraphID         string           `json:"graphUuid"`
	GenerationID    string           `json:"generationUuid"`
	ParentID        string           `json:"parentUuid,omitempty"`
	MergedParentIDs []string         `json:"mergedParentUuids"`
	SourceVersions  []SourceVersion  `json:"sourceVersions"`
	Citations       []CitationStance `json:"citations"`
	Images          []ImageInput     `json:"images"`
}

// UpdateExpressionInput 确认当前节点连续对话中形成的新表达。
type UpdateExpressionInput struct {
	NodeID          string `json:"nodeUuid"`
	ExpectedVersion uint32 `json:"expectedVersion"`
	GenerationID    string `json:"generationUuid"`
	ExpressionTitle string `json:"expressionTitle,omitempty"`
}

// NodeDocument 是节点自己的表达草案及发布状态。
type NodeDocument struct {
	Kind             string `json:"kind"`
	Status           string `json:"status"`
	DraftMarkdown    string `json:"draftMarkdown,omitempty"`
	PublishedVersion string `json:"publishedVersion,omitempty"`
	ErrorCode        string `json:"errorCode,omitempty"`
	ErrorMessage     string `json:"errorMessage,omitempty"`
}

// DocumentVersionView 是节点已发布表达的一次不可变版本。
type DocumentVersionView struct {
	Kind         string    `json:"kind"`
	Revision     uint32    `json:"revision"`
	Mode         string    `json:"mode"`
	Markdown     string    `json:"markdown"`
	ActorID      string    `json:"actorUuid"`
	ChangeKind   string    `json:"changeKind"`
	GenerationID string    `json:"generationUuid,omitempty"`
	CreatedAt    time.Time `json:"createdAt"`
}

// DeleteNodeInput 删除终端行动节点。
type DeleteNodeInput struct {
	NodeID          string `json:"nodeUuid"`
	ExpectedVersion uint32 `json:"expectedVersion"`
}

// PublishNodeDocumentInput 将节点当前 AI 草案发布为不可变文档版本。
type PublishNodeDocumentInput struct {
	NodeID          string `json:"nodeUuid"`
	ExpectedVersion uint32 `json:"expectedVersion"`
	Kind            string `json:"kind"`
}

// Document 是解析后的有效版本，空 ID 表示从未有明确版本。
type Document struct {
	ID       string
	NodeID   string
	ActorID  string
	Mode     string
	Markdown string
	Revision uint32
}

// Node 是事务内计算引用背景所需的行动事实。
type Node struct {
	ID               string
	AuthorID         string
	Version          uint32
	Number           uint32
	Level            uint32
	Title            string
	Objective        string
	Expression       Document
	ExpressionStatus string
}

// Edge 是引用一个来源 Action 的边；Stance 缺省为 adopt。
type Edge struct {
	SourceID, TargetID, Kind string
	Stance, Reason, Snapshot string
}

// Graph 是持有图锁后的完整一致上下文。
type Graph struct {
	ID               string
	Guide            string
	ActionPrompt     string
	ExpressionPrompt string
	NextNumber       uint32
	Nodes            []Node
	Edges            []Edge
}

// GenerationSource 固定生成时使用的直接来源 Action 与引用态度。
type GenerationSource struct {
	GraphID        string
	NodeID         string
	Kind           string
	Version        uint32
	ExpressionID   string
	ExpressionText string
	Stance         string
	Reason         string
	Snapshot       string
}

// Generation 是服务端存储的成功输出及它实际使用的上下文，不来自发布请求。
type Generation struct {
	ID                     string
	GraphID                string
	RequesterID            string
	Mode                   string
	ConversationNodeID     string
	ConversationOwnerID    string
	BaseVersion            uint32
	Guide                  string
	Title                  string
	Objective              string
	Expression             DocumentUpdate
	Sources                []GenerationSource
	Status                 string
	PromptVersion          string
	Confirmed              bool
	Completed              bool
	HasExpression          bool
	InheritedExpressionID  string
	ConversationID         string
	ConversationGraphID    string
	NextMessageSequence    uint32
	InputThroughSequence   uint32
	Output                 *ConversationMessage
	Messages               []ConversationMessage
	UsedMessages           []GenerationInput
	HasNewerRequesterInput bool
}

// ConversationMessage 是确认完整性校验所需的服务端消息事实。
type ConversationMessage struct {
	ID             string
	ConversationID string
	Sequence       uint32
	Speaker        string
	AuthorID       string
	Confirmed      bool
	PrivateOwnerID string
}

// GenerationInput 固定一次生成实际使用的消息及顺序。
type GenerationInput struct {
	MessageID      string
	ConversationID string
	Position       uint32
}

// Publication 是 application 验证后交给仓储原子落库的完整结果。
type Publication struct {
	ID           string
	ActorID      string
	GraphID      string
	Number       uint32
	Level        uint32
	HistoryCount uint32
	Guide        string
	Generation   Generation
	Sources      []GenerationSource
	Images       []ImageInput
	CreatedAt    time.Time
}

// Revision 描述不可变文档新版本及被替换的有效版本。
type Revision struct {
	NodeID          string
	Title           string
	GraphID         string
	Kind            string
	Previous        Document
	Document        DocumentUpdate
	GenerationID    string
	ActorID         string
	ExpectedVersion uint32
	Number          uint32
	ChangeKind      string
}

// Transaction 绑定一次图内写入事务，application 不接触数据库句柄。
type Transaction interface {
	submission.Log
	Graph(string) (Graph, error)
	NodeGraph(string) (string, error)
	Generation(string) (Generation, error)
	CheckAssets(...*string) error
	Publish(Publication) error
	InitializeNodeDocuments(graphID, nodeID, expressionVersionID string) error
	NodeDocuments(nodeID string) ([]NodeDocument, error)
	DocumentHistory(nodeID string) ([]DocumentVersionView, error)
	SaveNodeDocuments(nodeID string, documents []NodeDocument) error
	DeleteNode(graphID, nodeID string) error
	Revise(Revision) error
	NotifyExpressionPublished(nodeID string) error
	Confirm(generationID, nodeID string, initial bool) error
	View(string) (catalogue.ActionView, error)
}

// Store 提供账号锁及原子事务。
type Store interface {
	Within(context.Context, identity.Actor, func(Transaction) error) error
}
