// Package seo 提供站点地图公开资源索引的只读数据库查询。
package seo

import (
	"context"
	"time"

	appseo "github.com/singaurora/exec-graph/backend/internal/application/seo"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"gorm.io/gorm"
)

// Repository 封装站点地图所需的只读查询。
type Repository struct {
	db *gorm.DB
}

// New 创建 SEO 站点地图仓储。
func New(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

type sitemapRow struct {
	UUID      string    `gorm:"column:uuid"`
	UpdatedAt time.Time `gorm:"column:updated_at"`
}

// ListPublicSitemapItems 按最近更新时间读取全站公开引文图、观点、问题与活跃用户路径。
func (r *Repository) ListPublicSitemapItems(ctx context.Context, limitPerType int) ([]appseo.SitemapItem, error) {
	if limitPerType <= 0 {
		limitPerType = 5000
	}
	db := r.db.WithContext(ctx)
	items := make([]appseo.SitemapItem, 0, 128)

	var graphs []sitemapRow
	if err := db.Model(&model.Graph{}).
		Select("uuid, updated_at").
		Where("deleted_at IS NULL").
		Order("updated_at DESC, id DESC").
		Limit(limitPerType).
		Scan(&graphs).Error; err != nil {
		return nil, err
	}
	for _, row := range graphs {
		items = append(items, appseo.SitemapItem{Path: "/g/" + row.UUID, LastMod: row.UpdatedAt})
	}

	var expressions []sitemapRow
	if err := db.Model(&model.Expression{}).
		Select("uuid, updated_at").
		Where("deleted_at IS NULL").
		Order("updated_at DESC, id DESC").
		Limit(limitPerType).
		Scan(&expressions).Error; err != nil {
		return nil, err
	}
	for _, row := range expressions {
		items = append(items, appseo.SitemapItem{Path: "/e/" + row.UUID, LastMod: row.UpdatedAt})
	}

	var problems []sitemapRow
	if err := db.Model(&model.GraphProblem{}).
		Select("uuid, updated_at").
		Order("updated_at DESC, id DESC").
		Limit(limitPerType).
		Scan(&problems).Error; err != nil {
		return nil, err
	}
	for _, row := range problems {
		items = append(items, appseo.SitemapItem{Path: "/p/" + row.UUID, LastMod: row.UpdatedAt})
	}

	var users []sitemapRow
	if err := db.Model(&model.User{}).
		Select("uuid, updated_at").
		Where("disabled_at IS NULL").
		Order("updated_at DESC, id DESC").
		Limit(limitPerType).
		Scan(&users).Error; err != nil {
		return nil, err
	}
	for _, row := range users {
		items = append(items, appseo.SitemapItem{Path: "/u/" + row.UUID, LastMod: row.UpdatedAt})
	}

	return items, nil
}
