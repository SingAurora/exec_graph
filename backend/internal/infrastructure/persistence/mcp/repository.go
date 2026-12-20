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

// FindLatestActiveByUser 读取用户当前最新一枚未吊销的 MCP 令牌；若不存在返回 nil。
func (r *Repository) FindLatestActiveByUser(ctx context.Context, userUUID string) (*app.StoredToken, error) {
	var row model.MCPToken
	err := r.db.WithContext(ctx).
		Where("user_uuid = ? AND revoked_at IS NULL", userUUID).
		Order("created_at DESC, id DESC").
		First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	stored := toStoredToken(row)
	return &stored, nil
}

// ReplaceActive 在同一事务中吊销用户原有全部活跃令牌并写入新令牌。
func (r *Repository) ReplaceActive(ctx context.Context, userUUID string, token app.StoredToken, now time.Time) (app.StoredToken, error) {
	row := model.MCPToken{
		UUID:        token.UUID,
		UserUUID:    token.UserUUID,
		Name:        token.Name,
		TokenPrefix: token.TokenPrefix,
		TokenValue:  token.TokenValue,
		TokenHash:   token.TokenHash,
		CreatedAt:   token.CreatedAt,
	}
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&model.MCPToken{}).
			Where("user_uuid = ? AND revoked_at IS NULL", userUUID).
			Update("revoked_at", now).Error; err != nil {
			return err
		}
		return tx.Create(&row).Error
	})
	if err != nil {
		return app.StoredToken{}, err
	}
	return toStoredToken(row), nil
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
		TokenValue:  row.TokenValue,
		TokenHash:   row.TokenHash,
		LastUsedAt:  row.LastUsedAt,
		RevokedAt:   row.RevokedAt,
		CreatedAt:   row.CreatedAt,
	}
}
