package model

import "time"

// UserSkill 对应 user_skills，保存用户个人 Skill 清单的当前最新版（支持软删除，不存历史修订表）。
type UserSkill struct {
	ID        uint64     `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null"`
	UUID      string     `gorm:"column:uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_user_skills_uuid,priority:1"`
	UserUUID  string     `gorm:"column:user_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;index:ix_user_skills_user,priority:1;index:ix_user_skills_user_name,priority:1"`
	Name      string     `gorm:"column:name;type:varchar(64);not null;index:ix_user_skills_user_name,priority:2"`
	Summary   string     `gorm:"column:summary;type:varchar(256);not null;default:''"`
	Content   string     `gorm:"column:content;type:mediumtext;not null"`
	Version   uint32     `gorm:"column:version;type:int unsigned;not null;default:1"`
	CreatedAt time.Time  `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6)"`
	UpdatedAt time.Time  `gorm:"column:updated_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6);index:ix_user_skills_user,priority:3,sort:desc"`
	DeletedAt *time.Time `gorm:"column:deleted_at;type:datetime(6);index:ix_user_skills_user,priority:2"`
}

// TableName 固定表名。
func (UserSkill) TableName() string { return "user_skills" }

// ActionSkill 对应 action_skills，记录行动与个人 Skill 的轻量关联，并冗余保存 skill_name 供软删后兜底展示。
type ActionSkill struct {
	ID         uint64    `gorm:"column:id;type:bigint unsigned;primaryKey;autoIncrement;not null"`
	ActionUUID string    `gorm:"column:action_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_action_skills_pair,priority:1;index:ix_action_skills_action,priority:1"`
	SkillUUID  string    `gorm:"column:skill_uuid;type:char(36) CHARACTER SET ascii COLLATE ascii_bin;not null;uniqueIndex:uq_action_skills_pair,priority:2;index:ix_action_skills_skill,priority:1"`
	SkillName  string    `gorm:"column:skill_name;type:varchar(64);not null;default:''"`
	Position   uint16    `gorm:"column:position;type:smallint unsigned;not null;default:1"`
	CreatedAt  time.Time `gorm:"column:created_at;type:datetime(6);not null;default:CURRENT_TIMESTAMP(6)"`
}

// TableName 固定表名。
func (ActionSkill) TableName() string { return "action_skills" }
