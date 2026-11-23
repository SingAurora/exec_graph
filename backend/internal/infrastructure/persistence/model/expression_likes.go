package model

import "time"

// ExpressionLike 对应 expression_likes，一个用户对一条表达来源节点最多一个赞。
type ExpressionLike struct {
	ID                 uint64    `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null"`
	UUID               string    `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_likes_uuid,priority:1"`
	GraphUUID          string    `gorm:"column:graph_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_expression_likes_graph,priority:1"`
	ExpressionNodeUUID string    `gorm:"column:expression_node_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_likes_node_user,priority:1;index:ix_expression_likes_node,priority:1"`
	UserUUID           string    `gorm:"column:user_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_likes_node_user,priority:2;index:ix_expression_likes_user,priority:1"`
	CreatedAt          time.Time `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6)"`
}

// TableName 固定表名。
func (ExpressionLike) TableName() string { return "expression_likes" }
