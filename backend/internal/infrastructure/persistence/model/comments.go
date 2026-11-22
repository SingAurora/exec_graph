package model

import "time"

// ExpressionComment 对应 expression_comments，评论属于表达来源节点而不是行动节点。
type ExpressionComment struct {
	ID                    uint64     `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null;check:ck_expression_comments,(CHAR_LENGTH(TRIM(body)) > 0) AND (CHAR_LENGTH(body) <= 500)"`
	UUID                  string     `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_comments_uuid,priority:1"`
	GraphUUID             string     `gorm:"column:graph_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_expression_comments_graph,priority:1"`
	ExpressionNodeUUID    string     `gorm:"column:expression_node_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_expression_comments_node,priority:1"`
	ExpressionVersionUUID *string    `gorm:"column:expression_version_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;index:ix_expression_comments_version,priority:1"`
	ParentUUID            *string    `gorm:"column:parent_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;index:ix_expression_comments_parent,priority:1"`
	AuthorUUID            string     `gorm:"column:author_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_expression_comments_author,priority:1"`
	Body                  string     `gorm:"column:body;type:varchar(500);not null"`
	CreatedAt             time.Time  `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6);index:ix_expression_comments_node,priority:2"`
	UpdatedAt             time.Time  `gorm:"column:updated_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6)"`
	DeletedAt             *time.Time `gorm:"column:deleted_at;type:datetime(6);index:ix_expression_comments_node,priority:3"`
}

// TableName 固定表名。
func (ExpressionComment) TableName() string { return "expression_comments" }
