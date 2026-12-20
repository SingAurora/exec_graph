// Package mcp 实现 MCP 个人访问令牌的 MySQL 持久化仓储。
package mcp

import (
	"context"
	"errors"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/mcp"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"gorm.io/gorm"
)

// Repository 封装 mcp_tokens 表读写。
type Repository struct {
	db *gorm.DB
}

// New 创建 MCP 令牌仓储。
func New(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// CountActiveByUser 统计用户当前未吊销的令牌数。
func (r *Repository) CountActiveByUser(ctx context.Context, userUUID string) (int64, error) {
	var total int64
	err := r.db.WithContext(ctx).Model(&model.MCPToken{}).
		Where("user_uuid = ? AND revoked_at IS NULL", userUUID).
		Count(&total).Error
	return total, err
}

// Create 写入新令牌记录。
func (r *Repository) Create(ctx context.Context, token app.StoredToken) (app.StoredToken, error) {
	row := model.MCPToken{
		UUID:        token.UUID,
		UserUUID:    token.UserUUID,
		Name:        token.Name,
		TokenPrefix: token.TokenPrefix,
		TokenHash:   token.TokenHash,
		CreatedAt:   token.CreatedAt,
	}
	if err := r.db.WithContext(ctx).Create(&row).Error; err != nil {
		return app.StoredToken{}, err
	}
	return toStoredToken(row), nil
}

// ListActiveByUser 按创建时间倒序读取用户所有未吊销令牌。
func (r *Repository) ListActiveByUser(ctx context.Context, userUUID string) ([]app.StoredToken, error) {
	var rows []model.MCPToken
	err := r.db.WithContext(ctx).
		Where("user_uuid = ? AND revoked_at IS NULL", userUUID).
		Order("created_at DESC, id DESC").
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]app.StoredToken, 0, len(rows))
	for _, row := range rows {
		out = append(out, toStoredToken(row))
	}
	return out, nil
}

// Revoke 标记指定令牌为已吊销。
func (r *Repository) Revoke(ctx context.Context, userUUID, tokenUUID string, now time.Time) error {
	res := r.db.WithContext(ctx).Model(&model.MCPToken{}).
		Where("uuid = ? AND user_uuid = ? AND revoked_at IS NULL", tokenUUID, userUUID).
		Update("revoked_at", now)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return fault.New(fault.NotFound, "令牌不存在或已吊销")
	}
	return nil
}

// FindActorByTokenHash 校验有效令牌并返回对应活跃用户身份。
func (r *Repository) FindActorByTokenHash(ctx context.Context, tokenHash string) (app.AuthenticatedActor, error) {
	var tok model.MCPToken
	err := r.db.WithContext(ctx).
		Where("token_hash = ? AND revoked_at IS NULL", tokenHash).
		First(&tok).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return app.AuthenticatedActor{}, fault.New(fault.Unauthenticated, "MCP 访问令牌无效或已吊销")
	}
	if err != nil {
		return app.AuthenticatedActor{}, err
	}
	var user model.User
	err = r.db.WithContext(ctx).
		Select("uuid, disabled_at").
		Where("uuid = ?", tok.UserUUID).
		First(&user).Error
	if errors.Is(err, gorm.ErrRecordNotFound) || user.DisabledAt != nil {
		return app.AuthenticatedActor{}, fault.New(fault.Unauthenticated, "账号不存在或已停用")
	}
	if err != nil {
		return app.AuthenticatedActor{}, err
	}
	var cred model.UserCredential
	err = r.db.WithContext(ctx).
		Select("auth_version").
		Where("user_uuid = ?", tok.UserUUID).
		First(&cred).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return app.AuthenticatedActor{}, fault.New(fault.Unauthenticated, "账号凭证不存在")
	}
	if err != nil {
		return app.AuthenticatedActor{}, err
	}
	return app.AuthenticatedActor{
		Actor: identity.Actor{
			UserID:      user.UUID,
			AuthVersion: cred.AuthVersion,
		},
		TokenUUID: tok.UUID,
	}, nil
}

// TouchLastUsed 更新令牌最近使用时间。
func (r *Repository) TouchLastUsed(ctx context.Context, tokenUUID string, now time.Time) error {
	return r.db.WithContext(ctx).Model(&model.MCPToken{}).
		Where("uuid = ?", tokenUUID).
		Update("last_used_at", now).Error
}

func toStoredToken(row model.MCPToken) app.StoredToken {
	return app.StoredToken{
		UUID:        row.UUID,
		UserUUID:    row.UserUUID,
		Name:        row.Name,
		TokenPrefix: row.TokenPrefix,
		TokenHash:   row.TokenHash,
		LastUsedAt:  row.LastUsedAt,
		RevokedAt:   row.RevokedAt,
		CreatedAt:   row.CreatedAt,
	}
}
