package model

import "time"

// MCPDraft 保存外部 AI 客户端通过 MCP 提交、等待用户在网页只读预览后确认发布的行动或观点草稿。
type MCPDraft struct {
	ID          uint64    `gorm:"primaryKey;autoIncrement"`
	UUID        string    `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_mcp_drafts_uuid"`
	UserUUID    string    `gorm:"column:user_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:idx_mcp_drafts_user_updated,priority:1"`
	Kind        string    `gorm:"column:kind;type:varchar(16) CHARACTER SET ascii COLLATE ascii_bin;not null"`
	Mode        string    `gorm:"column:mode;type:varchar(16) CHARACTER SET ascii COLLATE ascii_bin;not null"`
	TargetUUID  *string   `gorm:"column:target_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin"`
	GraphUUID   *string   `gorm:"column:graph_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin"`
	Title       string    `gorm:"column:title;type:varchar(128);not null"`
	PayloadJSON string    `gorm:"column:payload_json;type:mediumtext;not null"`
	ClientModel string    `gorm:"column:client_model;type:varchar(64);not null"`
	CreatedAt   time.Time `gorm:"column:created_at;type:datetime;not null"`
	UpdatedAt   time.Time `gorm:"column:updated_at;type:datetime;not null;index:idx_mcp_drafts_user_updated,priority:2"`
}

// TableName 指定 MCP 待发布草稿表名。
func (MCPDraft) TableName() string { return "mcp_drafts" }
