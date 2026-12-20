package model

import "time"

// MCPToken 保存用户为外部 AI 客户端签发的个人访问令牌（每账号唯一活跃，支持本人随时查看复制与一键重置）。
type MCPToken struct {
	ID          uint64     `gorm:"primaryKey;autoIncrement"`
	UUID        string     `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_mcp_tokens_uuid"`
	UserUUID    string     `gorm:"column:user_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:idx_mcp_tokens_user_created,priority:1"`
	Name        string     `gorm:"column:name;type:varchar(64);not null"`
	TokenPrefix string     `gorm:"column:token_prefix;type:varchar(24);not null"`
	TokenValue  string     `gorm:"column:token_value;type:varchar(96) CHARACTER SET ascii COLLATE ascii_bin;not null;default:''"`
	TokenHash   string     `gorm:"column:token_hash;type:char(64) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_mcp_tokens_hash"`
	LastUsedAt  *time.Time `gorm:"column:last_used_at;type:datetime"`
	RevokedAt   *time.Time `gorm:"column:revoked_at;type:datetime"`
	CreatedAt   time.Time  `gorm:"column:created_at;type:datetime;not null;index:idx_mcp_tokens_user_created,priority:2"`
}

// TableName 指定 MCP 令牌表名。
func (MCPToken) TableName() string { return "mcp_tokens" }
