package catalogue

import "context"

// Repository 只暴露读取能力，不向 application 泄露 ORM。
type Repository interface {
	GraphsPage(context.Context, string, string, string, string, int, int) ([]GraphView, int, error)
	GraphsForAuthor(context.Context, string) ([]GraphView, error)
	GraphsForAuthorPage(context.Context, string, string, string, int, int) ([]GraphView, int, error)
	GraphsForFollowing(context.Context, string) ([]GraphView, error)
	Graph(context.Context, string) (GraphView, error)
	Profile(context.Context, string) (ProfileView, error)
	Following(context.Context, string) (FollowingView, error)
	ProfileStats(context.Context, string) (ProfileStatsView, error)
	ProfileCitationNetwork(context.Context, string) (ProfileCitationNetworkView, error)
	FeedUsersPage(context.Context, string, string, int, int) ([]FeedUserView, int, error)
	FeedUserGraph(context.Context, int) (FeedUserGraphView, error)
}

// Service 是目录读取用例入口。
type Service struct {
	repository Repository
}

// New 注入已创建的仓储和文件客户端。
func New(repository Repository) *Service {
	return &Service{repository: repository}
}

// Graph 读取图资料，允许显式演示 alias 映射。
func (s *Service) Graph(ctx context.Context, uuid string) (GraphView, error) {
	return s.repository.Graph(ctx, uuid)
}

// ProfileStats 读取当前账号侧栏统计。
func (s *Service) ProfileStats(ctx context.Context, uuid string) (ProfileStatsView, error) {
	return s.repository.ProfileStats(ctx, uuid)
}

// ProfileCitationNetwork 读取个人主页作者与其他用户的引用互动网络。
func (s *Service) ProfileCitationNetwork(ctx context.Context, uuid string) (ProfileCitationNetworkView, error) {
	return s.repository.ProfileCitationNetwork(ctx, uuid)
}

// Following 读取当前账号关注集合。
func (s *Service) Following(ctx context.Context, uuid string) (FollowingView, error) {
	return s.repository.Following(ctx, uuid)
}

// FeedUserGraph 读取发现页全站用户引用图谱（按被他人引用次数突出核心作者，排除自引）。
func (s *Service) FeedUserGraph(ctx context.Context, limit int) (FeedUserGraphView, error) {
	if limit <= 0 {
		limit = 30
	}
	if limit > 40 {
		limit = 40
	}
	out, err := s.repository.FeedUserGraph(ctx, limit)
	if err != nil {
		return FeedUserGraphView{}, err
	}
	if out.Nodes == nil {
		out.Nodes = []FeedUserGraphNodeView{}
	}
	if out.Edges == nil {
		out.Edges = []FeedUserGraphEdgeView{}
	}
	return out, nil
}
