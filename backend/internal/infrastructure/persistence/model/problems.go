package model

import "time"

// GraphProblem 对应 graph_problems，承载行动图下的攻关命题、引用规则、文字标准与当前最佳快照。
type GraphProblem struct {
	ID                  uint64    `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null;check:ck_graph_problems_citation_rule,(citation_rule IN ('cite_best', 'cite_latest', 'open'))"`
	UUID                string    `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_graph_problems_uuid,priority:1"`
	GraphUUID           string    `gorm:"column:graph_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_graph_problems_graph_activity,priority:1"`
	AuthorUUID          string    `gorm:"column:author_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_graph_problems_author,priority:1"`
	Title               string    `gorm:"column:title;type:varchar(64);not null"`
	DescriptionMarkdown string    `gorm:"column:description_markdown;type:text;not null"`
	CitationRule        string    `gorm:"column:citation_rule;type:varchar(16) CHARACTER SET ascii COLLATE ascii_bin;not null;default:'open'"`
	RuleText            string    `gorm:"column:rule_text;type:text;not null"`
	BestAnswerUUID      *string   `gorm:"column:best_answer_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin"`
	BestNodeUUID        *string   `gorm:"column:best_node_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin"`
	BestGeneration      uint32    `gorm:"column:best_generation;type:int unsigned;not null;default:0"`
	AnswerCount         uint32    `gorm:"column:answer_count;type:int unsigned;not null;default:0"`
	Version             uint32    `gorm:"column:version;type:int unsigned;not null;default:1"`
	LastActivityAt      time.Time `gorm:"column:last_activity_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6);index:ix_graph_problems_graph_activity,priority:2,sort:desc"`
	CreatedAt           time.Time `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6)"`
	UpdatedAt           time.Time `gorm:"column:updated_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6)"`
}

// TableName 固定表名。
func (GraphProblem) TableName() string { return "graph_problems" }

// ProblemAnswer 对应 problem_answers，保存回答关联节点、表达快照及完整的 AI 评审推理链。
type ProblemAnswer struct {
	ID                      uint64    `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null;check:ck_problem_answers_status,(review_status IN ('accepted', 'rejected'))"`
	UUID                    string    `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_problem_answers_uuid,priority:1"`
	ProblemUUID             string    `gorm:"column:problem_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_problem_answers_problem_status_time,priority:1;index:ix_problem_answers_problem_node,priority:1"`
	GraphUUID               string    `gorm:"column:graph_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_problem_answers_graph,priority:1"`
	NodeUUID                string    `gorm:"column:node_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_problem_answers_problem_node,priority:2"`
	AuthorUUID              string    `gorm:"column:author_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null"`
	ExpressionSnapshot      string    `gorm:"column:expression_snapshot;type:mediumtext;not null"`
	ReviewStatus            string    `gorm:"column:review_status;type:varchar(16) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_problem_answers_problem_status_time,priority:2"`
	ReviewSummary           string    `gorm:"column:review_summary;type:varchar(500);not null"`
	ReviewReasoningMarkdown string    `gorm:"column:review_reasoning_markdown;type:mediumtext;not null"`
	ReviewModel             string    `gorm:"column:review_model;type:varchar(64);not null"`
	ComparedBestAnswerUUID  *string   `gorm:"column:compared_best_answer_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin"`
	BestGeneration          uint32    `gorm:"column:best_generation;type:int unsigned;not null;default:0"`
	CreatedAt               time.Time `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6);index:ix_problem_answers_problem_status_time,priority:3,sort:desc"`
}

// TableName 固定表名。
func (ProblemAnswer) TableName() string { return "problem_answers" }
