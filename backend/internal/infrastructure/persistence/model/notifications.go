package model

import "time"

// Notification 对应 notifications，按接收者保存可独立已读的关注通知。
type Notification struct {
	ID                    uint64     `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null;check:ck_notifications,(type IN ('expression_published', 'problem_answer_accepted', 'problem_rule_updated', 'citation_created', 'problem_best_replaced'))"`
	UUID                  string     `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_notifications_uuid,priority:1"`
	RecipientUUID         string     `gorm:"column:recipient_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_notifications_dedupe,priority:1;index:ix_notifications_recipient,priority:1"`
	ActorUUID             string     `gorm:"column:actor_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_notifications_actor,priority:1"`
	Type                  string     `gorm:"column:type;type:varchar(24) CHARACTER SET ascii COLLATE ascii_bin;not null"`
	GraphUUID             string     `gorm:"column:graph_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_notifications_graph,priority:1"`
	NodeUUID              *string    `gorm:"column:node_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;index:ix_notifications_node,priority:1"`
	ExpressionVersionUUID *string    `gorm:"column:expression_version_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;index:ix_notifications_expression,priority:1"`
	SourceNodeUUID        *string    `gorm:"column:source_node_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;index:ix_notifications_source,priority:1"`
	ProblemUUID           *string    `gorm:"column:problem_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;index:ix_notifications_problem,priority:1"`
	Title                 string     `gorm:"column:title;type:varchar(120);not null"`
	Excerpt               string     `gorm:"column:excerpt;type:varchar(240);not null"`
	DedupeKey             string     `gorm:"column:dedupe_key;type:varchar(160);not null;uniqueIndex:uq_notifications_dedupe,priority:2"`
	ReadAt                *time.Time `gorm:"column:read_at;type:datetime(6);index:ix_notifications_recipient,priority:2"`
	CreatedAt             time.Time  `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6);index:ix_notifications_recipient,priority:3,sort:desc"`
}

// TableName 固定表名。
func (Notification) TableName() string { return "notifications" }
