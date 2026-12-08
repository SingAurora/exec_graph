package catalogue

import (
	"context"
	"strings"

	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

// FeedView 是内容流的当前页；Items 按当前筛选与排序顺序返回，Actions 包含所需祖先节点。
type FeedView struct {
	Items   []ActionView `json:"items"`
	Actions []ActionView `json:"actions"`
	Graphs  []GraphView  `json:"graphs"`
	Total   int          `json:"total"`
	HasMore bool         `json:"hasMore"`
}

const (
	feedDefaultLimit = 20
	feedMaxLimit     = 50
)

// Feed 读取表达内容流并支持关键词过滤与排序（recent / citations / latest）；先选出本页节点，再返回排序项与祖先。
func (s *Service) Feed(ctx context.Context, kind, keyword, sort string, page, limit int) (FeedView, error) {
	if kind != "expressions" {
		return FeedView{}, fault.New(fault.Invalid, "内容流类型不合法")
	}
	sort = strings.TrimSpace(sort)
	if sort == "" {
		sort = "recent"
	}
	if sort != "recent" && sort != "citations" && sort != "latest" {
		return FeedView{}, fault.New(fault.Invalid, "排序方式不合法")
	}
	if page < 1 {
		page = 1
	}
	if limit <= 0 {
		limit = feedDefaultLimit
	}
	if limit > feedMaxLimit {
		limit = feedMaxLimit
	}
	nodeIDs, total, err := s.repository.FeedNodeIDs(ctx, kind, strings.TrimSpace(keyword), sort, (page-1)*limit, limit)
	if err != nil {
		return FeedView{}, err
	}
	if len(nodeIDs) == 0 {
		return FeedView{Items: []ActionView{}, Actions: []ActionView{}, Graphs: []GraphView{}, Total: total, HasMore: false}, nil
	}
	actions, err := s.repository.NodeContext(ctx, nodeIDs)
	if err != nil {
		return FeedView{}, err
	}
	graphs, err := s.graphsForActions(ctx, actions)
	if err != nil {
		return FeedView{}, err
	}
	return FeedView{
		Items:   buildActionItems(nodeIDs, actions),
		Actions: actions,
		Graphs:  graphs,
		Total:   total,
		HasMore: page*limit < total,
	}, nil
}
