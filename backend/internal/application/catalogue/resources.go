package catalogue

import (
	"context"
	"strings"

	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

const resourceDefaultPageSize = 20

func normalizePage(page, size int) (int, int) {
	if page < 1 {
		page = 1
	}
	if size <= 0 {
		size = resourceDefaultPageSize
	}
	if size > 50 {
		size = 50
	}
	return page, size
}

func paginate[T any](items []T, page, size int) ([]T, bool) {
	start := (page - 1) * size
	if start > len(items) {
		start = len(items)
	}
	end := start + size
	if end > len(items) {
		end = len(items)
	}
	return items[start:end], end < len(items)
}

// ProfileInfo 读取单个用户资料。
func (s *Service) ProfileInfo(ctx context.Context, userUUID string) (ProfileView, error) {
	return s.repository.Profile(ctx, userUUID)
}

// ProfileGraphPage 按关键词筛选、排序并分页读取用户发起的图，图标题命中优先；仅支持 participants / activity 两种排序。
func (s *Service) ProfileGraphPage(ctx context.Context, userUUID, keyword, sort string, page, size int) (GraphPageView, error) {
	sort = strings.TrimSpace(sort)
	if sort == "" {
		sort = "activity"
	}
	if sort != "participants" && sort != "activity" {
		return GraphPageView{}, fault.New(fault.Invalid, "引文图排序方式不合法")
	}
	page, size = normalizePage(page, size)
	items, total, err := s.repository.GraphsForAuthorPage(ctx, userUUID, strings.TrimSpace(keyword), sort, (page-1)*size, size)
	if err != nil {
		return GraphPageView{}, err
	}
	return GraphPageView{Items: items, Page: page, PageSize: size, Total: total, HasMore: page*size < total}, nil
}

// ProfileListPage 是用户资料列表页。
type ProfileListPage struct {
	Items    []ProfileView `json:"items"`
	Page     int           `json:"page"`
	PageSize int           `json:"pageSize"`
	Total    int           `json:"total"`
	HasMore  bool          `json:"hasMore"`
}

// FeedUserPage 读取发现页用户流，支持昵称与简介关键词筛选以及 citations / recent 排序。
func (s *Service) FeedUserPage(ctx context.Context, keyword, sort string, page, size int) (FeedUserPageView, error) {
	sort = strings.TrimSpace(sort)
	if sort == "" {
		sort = "citations"
	}
	if sort != "citations" && sort != "recent" {
		return FeedUserPageView{}, fault.New(fault.Invalid, "排序方式不合法")
	}
	page, size = normalizePage(page, size)
	items, total, err := s.repository.FeedUsersPage(ctx, strings.TrimSpace(keyword), sort, (page-1)*size, size)
	if err != nil {
		return FeedUserPageView{}, err
	}
	if items == nil {
		items = []FeedUserView{}
	}
	return FeedUserPageView{Items: items, Page: page, PageSize: size, Total: total, HasMore: page*size < total}, nil
}

// FollowingGraphPage 读取关注的图。
func (s *Service) FollowingGraphPage(ctx context.Context, userUUID string, page, size int) (GraphPageView, error) {
	page, size = normalizePage(page, size)
	graphs, err := s.repository.GraphsForFollowing(ctx, userUUID)
	if err != nil {
		return GraphPageView{}, err
	}
	items, hasMore := paginate(graphs, page, size)
	return GraphPageView{Items: items, Page: page, PageSize: size, Total: len(graphs), HasMore: hasMore}, nil
}

// FollowingUserPage 读取关注的用户。
func (s *Service) FollowingUserPage(ctx context.Context, userUUID string, page, size int) (ProfileListPage, error) {
	page, size = normalizePage(page, size)
	sources, err := s.repository.Following(ctx, userUUID)
	if err != nil {
		return ProfileListPage{}, err
	}
	items, hasMore := paginate(sources.Users, page, size)
	return ProfileListPage{Items: items, Page: page, PageSize: size, Total: len(sources.Users), HasMore: hasMore}, nil
}
