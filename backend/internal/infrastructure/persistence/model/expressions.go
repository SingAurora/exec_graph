// Package model 定义持久化模型。所有关联均为 UUID 标量，不声明 ORM 关联或数据库外键。
package model

import "time"

// Expression 对应 expressions，承载发布在某张图下的最终观点文本（论文）。
type Expression struct {
	ID               uint64     `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null;index:ix_expressions_graph_time,priority:4,sort:desc;index:ix_expressions_author_time,priority:4,sort:desc;check:ck_expressions,(CHAR_LENGTH(TRIM(markdown)) > 0) AND (version > 0)"`
	UUID             string     `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expressions_uuid,priority:1"`
	GraphUUID        string     `gorm:"column:graph_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_expressions_graph_time,priority:1;index:ix_expressions_graph_author,priority:1"`
	AuthorUUID       string     `gorm:"column:author_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_expressions_author_time,priority:1;index:ix_expressions_graph_author,priority:2"`
	Title            string     `gorm:"column:title;type:varchar(64);not null;default:''"`
	Markdown         string     `gorm:"column:markdown;type:mediumtext;not null"`
	Model            string     `gorm:"column:model;type:varchar(100) CHARACTER SET ascii COLLATE ascii_bin;not null;default:''"`
	ConversationUUID *string    `gorm:"column:conversation_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;index:ix_expressions_conversation,priority:1"`
	Version          uint32     `gorm:"column:version;type:int unsigned;not null;default:1"`
	CreatedAt        time.Time  `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6);index:ix_expressions_graph_time,priority:3,sort:desc;index:ix_expressions_author_time,priority:3,sort:desc"`
	UpdatedAt        time.Time  `gorm:"column:updated_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6)"`
	DeletedAt        *time.Time `gorm:"column:deleted_at;type:datetime(6);index:ix_expressions_graph_time,priority:2;index:ix_expressions_author_time,priority:2"`
}

// TableName 固定表名。
func (Expression) TableName() string { return "expressions" }

// ExpressionAction 对应 expression_actions，关联表达与其依据的个人行动，不做快照。
type ExpressionAction struct {
	ID             uint64    `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null"`
	ExpressionUUID string    `gorm:"column:expression_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_actions_pair,priority:1;index:ix_expression_actions_expr,priority:1"`
	ActionUUID     string    `gorm:"column:action_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_actions_pair,priority:2;index:ix_expression_actions_action,priority:1"`
	SortOrder      uint16    `gorm:"column:sort_order;type:smallint unsigned;not null;default:1;index:ix_expression_actions_expr,priority:2"`
	CreatedAt      time.Time `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6)"`
}

// TableName 固定表名。
func (ExpressionAction) TableName() string { return "expression_actions" }

// ExpressionCitation 对应 expression_citations，记录同图内表达对他人表达的引用关系与立场。
type ExpressionCitation struct {
	ID                   uint64    `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null;check:ck_expression_citations,(source_expression_uuid <> target_expression_uuid) AND (stance IN ('adopt', 'doubt', 'reject'))"`
	UUID                 string    `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_citations_uuid,priority:1"`
	GraphUUID            string    `gorm:"column:graph_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_expression_citations_graph_time,priority:1"`
	SourceExpressionUUID string    `gorm:"column:source_expression_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_citations_pair,priority:2;index:ix_expression_citations_source,priority:1"`
	TargetExpressionUUID string    `gorm:"column:target_expression_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_citations_pair,priority:1;index:ix_expression_citations_target,priority:1"`
	Stance               string    `gorm:"column:stance;type:varchar(8) CHARACTER SET ascii COLLATE ascii_bin;not null;default:'adopt'"`
	Opinion              string    `gorm:"column:opinion;type:text;not null"`
	CreatedAt            time.Time `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6);index:ix_expression_citations_graph_time,priority:2,sort:desc"`
}

// TableName 固定表名。
func (ExpressionCitation) TableName() string { return "expression_citations" }

// ExpressionConversation 对应 expression_conversations，承载作者与平台固定 AI 形成及修改表达的推理对话。
type ExpressionConversation struct {
	ID                  uint64    `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null"`
	UUID                string    `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_conversations_uuid,priority:1"`
	GraphUUID           string    `gorm:"column:graph_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_expression_conversations_graph,priority:1"`
	OwnerUUID           string    `gorm:"column:owner_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_expression_conversations_owner,priority:1"`
	ExpressionUUID      *string   `gorm:"column:expression_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;index:ix_expression_conversations_expr,priority:1"`
	NextMessageSequence uint32    `gorm:"column:next_message_sequence;type:int unsigned;not null;default:1"`
	Version             uint32    `gorm:"column:version;type:int unsigned;not null;default:1"`
	CreatedAt           time.Time `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6)"`
	UpdatedAt           time.Time `gorm:"column:updated_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6)"`
}

// TableName 固定表名。
func (ExpressionConversation) TableName() string { return "expression_conversations" }

// ExpressionMessage 对应 expression_messages，记录表达推理对话中的用户与 AI 消息。
type ExpressionMessage struct {
	ID               uint64     `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null;check:ck_expression_messages,(sequence_number > 0) AND (speaker IN ('user', 'ai')) AND (CHAR_LENGTH(TRIM(body)) > 0)"`
	UUID             string     `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_messages_uuid,priority:1"`
	ConversationUUID string     `gorm:"column:conversation_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_messages_seq,priority:1"`
	SequenceNumber   uint32     `gorm:"column:sequence_number;type:int unsigned;not null;uniqueIndex:uq_expression_messages_seq,priority:2"`
	Speaker          string     `gorm:"column:speaker;type:varchar(8) CHARACTER SET ascii COLLATE ascii_bin;not null"`
	AuthorUUID       *string    `gorm:"column:author_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;index:ix_expression_messages_author,priority:1"`
	Body             string     `gorm:"column:body;type:mediumtext;not null"`
	ConfirmedAt      *time.Time `gorm:"column:confirmed_at;type:datetime(6)"`
	CreatedAt        time.Time  `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6)"`
}

// TableName 固定表名。
func (ExpressionMessage) TableName() string { return "expression_messages" }

// ExpressionGeneration 对应 expression_generations，记录每轮固定 AI 在三前提下生成的候选标题与正文。
type ExpressionGeneration struct {
	ID                   uint64     `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null;check:ck_expression_generations,(status IN ('pending', 'succeeded', 'failed'))"`
	UUID                 string     `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_generations_uuid,priority:1"`
	ConversationUUID     string     `gorm:"column:conversation_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_generations_req,priority:1;index:ix_expression_generations_conv,priority:1"`
	GraphUUID            string     `gorm:"column:graph_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_expression_generations_graph,priority:1"`
	ExpressionUUID       *string    `gorm:"column:expression_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;index:ix_expression_generations_expr,priority:1"`
	RequestedByUUID      string     `gorm:"column:requested_by_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_expression_generations_requester,priority:1"`
	RequestKey           string     `gorm:"column:request_key;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_generations_req,priority:2"`
	Status               string     `gorm:"column:status;type:varchar(12) CHARACTER SET ascii COLLATE ascii_bin;not null;default:'pending'"`
	InputThroughSequence uint32     `gorm:"column:input_through_sequence;type:int unsigned;not null"`
	OutputMessageUUID    *string    `gorm:"column:output_message_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;index:ix_expression_generations_out,priority:1"`
	PromptSnapshot       string     `gorm:"column:prompt_snapshot;type:text;not null"`
	ActionUUIDsJSON      string     `gorm:"column:action_uuids_json;type:text;not null"`
	CitationsJSON        string     `gorm:"column:citations_json;type:text;not null"`
	ProblemUUID          *string    `gorm:"column:problem_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;index:ix_expression_generations_problem,priority:1"`
	ProblemRuleSatisfied bool       `gorm:"column:problem_rule_satisfied;type:tinyint(1);not null;default:0"`
	ProblemRuleFeedback  string     `gorm:"column:problem_rule_feedback;type:varchar(512);not null;default:''"`
	GraphPromptFeedback  string     `gorm:"column:graph_prompt_feedback;type:varchar(512);not null;default:''"`
	Model                string     `gorm:"column:model;type:varchar(100) CHARACTER SET ascii COLLATE ascii_bin;not null"`
	GeneratedTitle       string     `gorm:"column:generated_title;type:varchar(64);not null;default:''"`
	GeneratedMarkdown    string     `gorm:"column:generated_markdown;type:mediumtext;not null"`
	InputTokens          *uint32    `gorm:"column:input_tokens;type:int unsigned"`
	OutputTokens         *uint32    `gorm:"column:output_tokens;type:int unsigned"`
	ErrorCode            *string    `gorm:"column:error_code;type:varchar(64) CHARACTER SET ascii COLLATE ascii_bin"`
	CreatedAt            time.Time  `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6);index:ix_expression_generations_conv,priority:2,sort:desc"`
	CompletedAt          *time.Time `gorm:"column:completed_at;type:datetime(6)"`
	ConfirmedAt          *time.Time `gorm:"column:confirmed_at;type:datetime(6)"`
}

// TableName 固定表名。
func (ExpressionGeneration) TableName() string { return "expression_generations" }

// ExpressionTag 对应 user_expression_tags，存储当前登录用户对观点的个人私有标签（仅本人可见，用于快速检索与引用筛选）。
type ExpressionTag struct {
	ID             uint64    `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null;check:ck_user_expression_tags,CHAR_LENGTH(TRIM(tag)) > 0"`
	UserUUID       string    `gorm:"column:user_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_user_expression_tags_triplet,priority:1;index:ix_user_expression_tags_user_graph_tag,priority:1;index:ix_user_expression_tags_user_time,priority:1"`
	GraphUUID      string    `gorm:"column:graph_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_user_expression_tags_user_graph_tag,priority:2"`
	ExpressionUUID string    `gorm:"column:expression_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_user_expression_tags_triplet,priority:2;index:ix_user_expression_tags_expr,priority:1"`
	Tag            string    `gorm:"column:tag;type:varchar(32);not null;uniqueIndex:uq_user_expression_tags_triplet,priority:3;index:ix_user_expression_tags_user_graph_tag,priority:3"`
	CreatedAt      time.Time `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6);index:ix_user_expression_tags_user_time,priority:2,sort:desc"`
}

// TableName 固定表名。
func (ExpressionTag) TableName() string { return "user_expression_tags" }
