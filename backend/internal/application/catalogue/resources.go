package catalogue

import (
	"context"
	"strings"

	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

// ActionPageView 是一个行动类资源页：Items 只含当前页被选中的节点，Actions 含这些节点和祖先。
type ActionPageView struct {
	Items    []ActionView `json:"items"`
	Actions  []ActionView `json:"actions"`
	Graphs   []GraphView  `json:"graphs"`
	Page     int          `json:"page"`
	PageSize int          `json:"pageSize"`
	Total    int          `json:"total"`
	HasMore  bool         `json:"hasMore"`
}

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

func buildActionItems(ids []string, actions []ActionView) []ActionView {
	byID := make(map[string]ActionView, len(actions))
	for _, action := range actions {
		byID[action.ID] = action
	}
	items := make([]ActionView, 0, len(ids))
	for _, id := range ids {
		if action, ok := byID[id]; ok {
			items = append(items, action)
		}
	}
	return items
}

func (s *Service) graphsForActions(ctx context.Context, actions []ActionView) ([]GraphView, error) {
	seen := map[string]bool{}
	out := make([]GraphView, 0)
	for _, action := range actions {
		if seen[action.GraphID] {
			continue
		}
		seen[action.GraphID] = true
		graph, err := s.repository.Graph(ctx, action.GraphID)
		if err != nil {
			return nil, err
		}
		out = append(out, graph)
	}
	return out, nil
}

// ProfileInfo 读取单个用户资料。
func (s *Service) ProfileInfo(ctx context.Context, userUUID string) (ProfileView, error) {
	return s.repository.Profile(ctx, userUUID)
}

// ProfileHighlightList 读取用户主页的全部精选表达，严格保留精选排序并返回所需上下文。
func (s *Service) ProfileHighlightList(ctx context.Context, userUUID string) (ActionPageView, error) {
	ids, err := s.repository.ProfileHighlightNodeIDs(ctx, userUUID)
	if err != nil {
		return ActionPageView{}, err
	}
	if len(ids) == 0 {
		return ActionPageView{Items: []ActionView{}, Actions: []ActionView{}, Graphs: []GraphView{}, Page: 1, PageSize: 0, Total: 0, HasMore: false}, nil
	}
	actions, err := s.repository.NodeContext(ctx, ids)
	if err != nil {
		return ActionPageView{}, err
	}
	graphs, err := s.graphsForActions(ctx, actions)
	if err != nil {
		return ActionPageView{}, err
	}
	items := buildActionItems(ids, actions)
	return ActionPageView{Items: items, Actions: actions, Graphs: graphs, Page: 1, PageSize: len(items), Total: len(items), HasMore: false}, nil
}

// ProfileActionPage 按资源读取用户表达、约定或行动页，只加载种子节点和祖先；表达支持关键词筛选。
func (s *Service) ProfileActionPage(ctx context.Context, userUUID, resource, keyword string, page, size int) (ActionPageView, error) {
	page, size = normalizePage(page, size)
	if resource != "action" && resource != "expression" {
		return ActionPageView{}, fault.New(fault.Invalid, "个人主页资源类型不合法")
	}
	ids, total, err := s.repository.ProfileResourceNodeIDs(ctx, userUUID, resource, strings.TrimSpace(keyword), (page-1)*size, size)
	if err != nil {
		return ActionPageView{}, err
	}
	actions, err := s.repository.NodeContext(ctx, ids)
	if err != nil {
		return ActionPageView{}, err
	}
	graphs, err := s.graphsForActions(ctx, actions)
	if err != nil {
		return ActionPageView{}, err
	}
	return ActionPageView{Items: buildActionItems(ids, actions), Actions: actions, Graphs: graphs, Page: page, PageSize: size, Total: total, HasMore: page*size < total}, nil
}

// ProfileGraphPage 读取用户发起的图。
func (s *Service) ProfileGraphPage(ctx context.Context, userUUID string, page, size int) (GraphPageView, error) {
	page, size = normalizePage(page, size)
	graphs, err := s.repository.GraphsForAuthor(ctx, userUUID)
	if err != nil {
		return GraphPageView{}, err
	}
	items, hasMore := paginate(graphs, page, size)
	return GraphPageView{Items: items, Page: page, PageSize: size, Total: len(graphs), HasMore: hasMore}, nil
}

// ProfileList 是用户资料列表页。
type ProfileListPage struct {
	Items    []ProfileView `json:"items"`
	Page     int           `json:"page"`
	PageSize int           `json:"pageSize"`
	Total    int           `json:"total"`
	HasMore  bool          `json:"hasMore"`
}

// FollowingActionPage 按资源读取关注表达或约定页，只加载种子节点和祖先。
func (s *Service) FollowingActionPage(ctx context.Context, userUUID, resource string, page, size int) (ActionPageView, error) {
	page, size = normalizePage(page, size)
	if resource != "expression" {
		return ActionPageView{}, fault.New(fault.Invalid, "关注资源类型不合法")
	}
	ids, total, err := s.repository.FollowingResourceNodeIDs(ctx, userUUID, resource, (page-1)*size, size)
	if err != nil {
		return ActionPageView{}, err
	}
	actions, err := s.repository.NodeContext(ctx, ids)
	if err != nil {
		return ActionPageView{}, err
	}
	graphs, err := s.graphsForActions(ctx, actions)
	if err != nil {
		return ActionPageView{}, err
	}
	return ActionPageView{Items: buildActionItems(ids, actions), Actions: actions, Graphs: graphs, Page: page, PageSize: size, Total: total, HasMore: page*size < total}, nil
}

// FollowingCitationPage 读取关注用户新建的引用，并带上双方节点供前端展示。
func (s *Service) FollowingCitationPage(ctx context.Context, userUUID string, page, size int) (ActionPageView, error) {
	page, size = normalizePage(page, size)
	ids, total, err := s.repository.FollowingCitationTargetIDs(ctx, userUUID, (page-1)*size, size)
	if err != nil {
		return ActionPageView{}, err
	}
	return s.citationActionPage(ctx, ids, total, page, size)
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

// ProfileCitationPage 读取指定用户发起的或收到的引用。
func (s *Service) ProfileCitationPage(ctx context.Context, userUUID, direction string, page, size int) (ActionPageView, error) {
	direction = strings.TrimSpace(direction)
	if direction == "" {
		direction = "outgoing"
	}
	if direction != "outgoing" && direction != "incoming" {
		return ActionPageView{}, fault.New(fault.Invalid, "引用方向参数不合法")
	}
	page, size = normalizePage(page, size)
	ids, total, err := s.repository.ProfileCitationTargetIDs(ctx, userUUID, direction, (page-1)*size, size)
	if err != nil {
		return ActionPageView{}, err
	}
	return s.citationActionPage(ctx, ids, total, page, size)
}

func (s *Service) citationActionPage(ctx context.Context, ids []string, total, page, size int) (ActionPageView, error) {
	targets, err := s.repository.NodeContext(ctx, ids)
	if err != nil {
		return ActionPageView{}, err
	}
	sourceIDs := make([]string, 0)
	seen := map[string]bool{}
	for _, target := range targets {
		for _, citation := range target.Citations {
			if !seen[citation.SourceID] {
				seen[citation.SourceID] = true
				sourceIDs = append(sourceIDs, citation.SourceID)
			}
		}
	}
	sources, err := s.repository.NodeContext(ctx, sourceIDs)
	if err != nil {
		return ActionPageView{}, err
	}
	actions := append([]ActionView{}, targets...)
	for _, source := range sources {
		found := false
		for _, action := range actions {
			if action.ID == source.ID {
				found = true
				break
			}
		}
		if !found {
			actions = append(actions, source)
		}
	}
	graphs, err := s.graphsForActions(ctx, actions)
	if err != nil {
		return ActionPageView{}, err
	}
	return ActionPageView{Items: buildActionItems(ids, actions), Actions: actions, Graphs: graphs, Page: page, PageSize: size, Total: total, HasMore: page*size < total}, nil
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
