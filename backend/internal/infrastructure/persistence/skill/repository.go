// Package skill 实现个人 Skill 清单的 MySQL/GORM 持久化仓储。
package skill

import (
	"context"
	"errors"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/skill"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Repository 持有 GORM 数据库句柄。
type Repository struct {
	db *gorm.DB
}

// New 创建个人 Skill 仓储。
func New(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// ListByUser 返回指定用户未删除的全部 Skill 及其关联的未删除行动数。
func (r *Repository) ListByUser(ctx context.Context, userUUID string) ([]app.Record, error) {
	var rows []model.UserSkill
	if err := r.db.WithContext(ctx).
		Where("user_uuid = ? AND deleted_at IS NULL", userUUID).
		Order("updated_at DESC, id DESC").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	return r.hydrate(ctx, rows)
}

// FindByUUID 读取单条未删除 Skill 及关联行动数。
func (r *Repository) FindByUUID(ctx context.Context, skillUUID string) (app.Record, error) {
	var row model.UserSkill
	if err := r.db.WithContext(ctx).
		Where("uuid = ? AND deleted_at IS NULL", skillUUID).
		First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.Record{}, fault.New(fault.NotFound, "Skill 不存在或已移除")
		}
		return app.Record{}, err
	}
	list, err := r.hydrate(ctx, []model.UserSkill{row})
	if err != nil || len(list) == 0 {
		return app.Record{}, err
	}
	return list[0], nil
}

// Upsert 在事务内按 (userUUID, name) 创建或更新最新一版 Skill。
func (r *Repository) Upsert(ctx context.Context, userUUID, name, summary, content string) (app.Record, error) {
	var targetUUID string
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		row, err := UpsertTx(tx, userUUID, name, summary, content)
		if err != nil {
			return err
		}
		targetUUID = row.UUID
		return nil
	})
	if err != nil {
		return app.Record{}, err
	}
	return r.FindByUUID(ctx, targetUUID)
}

// UpsertTx 供跨仓储事务（如行动发布同步 usedSkills）复用，按 (userUUID, name) 幂等写入最新一版 Skill。
func UpsertTx(tx *gorm.DB, userUUID, name, summary, content string) (model.UserSkill, error) {
	now := timezone.InChina(time.Now())
	var existing model.UserSkill
	err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("user_uuid = ? AND name = ? AND deleted_at IS NULL", userUUID, name).
		First(&existing).Error
	if err == nil {
		updates := map[string]any{}
		changed := false
		if summary != "" && summary != existing.Summary {
			updates["summary"] = summary
			existing.Summary = summary
			changed = true
		}
		if content != "" && content != existing.Content {
			updates["content"] = content
			existing.Content = content
			changed = true
		}
		if changed {
			updates["version"] = existing.Version + 1
			updates["updated_at"] = now
			existing.Version++
			existing.UpdatedAt = now
			if err := tx.Model(&model.UserSkill{}).Where("id = ?", existing.ID).Updates(updates).Error; err != nil {
				return model.UserSkill{}, err
			}
		}
		return existing, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return model.UserSkill{}, err
	}
	created := model.UserSkill{
		UUID:      id.New(),
		UserUUID:  userUUID,
		Name:      name,
		Summary:   summary,
		Content:   content,
		Version:   1,
		CreatedAt: now,
		UpdatedAt: now,
	}
	if err := tx.Create(&created).Error; err != nil {
		return model.UserSkill{}, err
	}
	return created, nil
}

// SoftDelete 软删除作者本人的一条 Skill，不删除 action_skills 关联行以便历史行动展示名称兜底。
func (r *Repository) SoftDelete(ctx context.Context, skillUUID, userUUID string) error {
	now := timezone.InChina(time.Now())
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var row model.UserSkill
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("uuid = ? AND deleted_at IS NULL", skillUUID).
			First(&row).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fault.New(fault.NotFound, "Skill 不存在或已移除")
			}
			return err
		}
		if row.UserUUID != userUUID {
			return fault.New(fault.Forbidden, "只能删除自己的 Skill")
		}
		return tx.Model(&model.UserSkill{}).Where("id = ?", row.ID).Update("deleted_at", now).Error
	})
}

func (r *Repository) hydrate(ctx context.Context, rows []model.UserSkill) ([]app.Record, error) {
	if len(rows) == 0 {
		return []app.Record{}, nil
	}
	uuids := make([]string, 0, len(rows))
	for _, row := range rows {
		uuids = append(uuids, row.UUID)
	}
	type countRow struct {
		SkillUUID string `gorm:"column:skill_uuid"`
		Total     int    `gorm:"column:total"`
	}
	var counts []countRow
	if err := r.db.WithContext(ctx).
		Table("action_skills AS s").
		Select("s.skill_uuid, COUNT(*) AS total").
		Joins("INNER JOIN actions AS a ON a.uuid = s.action_uuid AND a.deleted_at IS NULL").
		Where("s.skill_uuid IN ?", uuids).
		Group("s.skill_uuid").
		Scan(&counts).Error; err != nil {
		return nil, err
	}
	countMap := make(map[string]int, len(counts))
	for _, c := range counts {
		countMap[c.SkillUUID] = c.Total
	}
	out := make([]app.Record, 0, len(rows))
	for _, row := range rows {
		out = append(out, app.Record{
			UUID:       row.UUID,
			UserUUID:   row.UserUUID,
			Name:       row.Name,
			Summary:    row.Summary,
			Content:    row.Content,
			Version:    row.Version,
			UsageCount: countMap[row.UUID],
			CreatedAt:  row.CreatedAt,
			UpdatedAt:  row.UpdatedAt,
		})
	}
	return out, nil
}
