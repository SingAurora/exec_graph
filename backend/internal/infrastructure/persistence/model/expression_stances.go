// Package model 定义持久化模型。所有关联均为 UUID 标量，不声明 ORM 关联或数据库外键。
package model

import "time"

// ExpressionStance 对应 expression_stances，保存任意读者对某节点表达的认可、质疑或反对表态及说明。
type ExpressionStance struct {
	ID        uint64    `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null"`
	UUID      string    `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_stances_uuid,priority:1"`
	GraphUUID string    `gorm:"column:graph_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_expression_stances_graph,priority:1"`
	NodeUUID  string    `gorm:"column:node_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_stances_node_user,priority:1;index:ix_expression_stances_node_time,priority:1"`
	UserUUID  string    `gorm:"column:user_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_expression_stances_node_user,priority:2"`
	Stance    string    `gorm:"column:stance;type:varchar(8) CHARACTER SET ascii COLLATE ascii_bin;not null;check:ck_expression_stances,(stance = 'adopt') OR ((stance IN ('doubt', 'reject')) AND (CHAR_LENGTH(TRIM(opinion)) > 0))"`
	Opinion   string    `gorm:"column:opinion;type:text;not null"`
	CreatedAt time.Time `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6);index:ix_expression_stances_node_time,priority:2,sort:desc"`
	UpdatedAt time.Time `gorm:"column:updated_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6)"`
}

// TableName 固定表名，避免依赖 ORM 复数推断。
func (ExpressionStance) TableName() string { return "expression_stances" }
