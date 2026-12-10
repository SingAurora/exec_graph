// Package model 定义持久化模型。所有关联均为 UUID 标量，不声明 ORM 关联或数据库外键。
package model

import "time"

// PersonalAction 对应 actions，承载用户的个人行动库记录，可被多张图下的表达复用为依据。
type PersonalAction struct {
	ID         uint64     `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null;index:ix_actions_author_time,priority:4,sort:desc;check:ck_actions,(CHAR_LENGTH(TRIM(markdown)) > 0) AND (version > 0)"`
	UUID       string     `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_actions_uuid,priority:1"`
	AuthorUUID string     `gorm:"column:author_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_actions_author_time,priority:1"`
	Title      string     `gorm:"column:title;type:varchar(120);not null;default:''"`
	Markdown   string     `gorm:"column:markdown;type:mediumtext;not null"`
	Version    uint32     `gorm:"column:version;type:int unsigned;not null;default:1"`
	CreatedAt  time.Time  `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6);index:ix_actions_author_time,priority:3,sort:desc"`
	UpdatedAt  time.Time  `gorm:"column:updated_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6)"`
	DeletedAt  *time.Time `gorm:"column:deleted_at;type:datetime(6);index:ix_actions_author_time,priority:2"`
}

// TableName 固定表名，避免依赖 ORM 复数推断。
func (PersonalAction) TableName() string { return "actions" }

// PersonalActionImage 对应 personal_action_images，保存个人行动附带的站内上传图片或外链图片。
type PersonalActionImage struct {
	ID          uint64  `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null;check:ck_personal_action_images,(position > 0) AND ((asset_uuid IS NOT NULL AND external_url IS NULL) OR (asset_uuid IS NULL AND external_url IS NOT NULL AND CHAR_LENGTH(external_url) > 0))"`
	ActionUUID  string  `gorm:"column:action_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_personal_action_images_pos,priority:1"`
	AssetUUID   *string `gorm:"column:asset_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;index:ix_personal_action_images_asset,priority:1"`
	ExternalURL *string `gorm:"column:external_url;type:text"`
	Position    uint16  `gorm:"column:position;type:smallint unsigned;not null;uniqueIndex:uq_personal_action_images_pos,priority:2"`
	AltText     string  `gorm:"column:alt_text;type:varchar(500);not null;default:''"`
}

// TableName 固定表名。
func (PersonalActionImage) TableName() string { return "personal_action_images" }
