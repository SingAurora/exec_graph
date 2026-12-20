// Package seo 聚合面向搜索引擎公开抓取与分享卡片的语义页面数据与站点地图条目。
package seo

import (
	"context"
	"strings"
	"time"

	appcatalogue "github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	appexpression "github.com/singaurora/exec-graph/backend/internal/application/expression"
	apppersonalaction "github.com/singaurora/exec-graph/backend/internal/application/personalaction"
	appproblem "github.com/singaurora/exec-graph/backend/internal/application/problem"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// SitemapItem 描述站点地图中的单个公开 URL 及其最近更新时间。
type SitemapItem struct {
	Path    string
	LastMod time.Time
}

// SitemapRepository 读取全站可供搜索引擎收录的公开资源索引。
type SitemapRepository interface {
	ListPublicSitemapItems(ctx context.Context, limitPerType int) ([]SitemapItem, error)
}

// GraphPageData 聚合单张公开引文图页的完整直出数据。
type GraphPageData struct {
	Graph       appcatalogue.GraphView
	Problems    []appproblem.ProblemView
	Expressions []appexpression.ExpressionView
}

// ExpressionPageData 聚合单篇公开观点页的完整直出数据。
type ExpressionPageData struct {
	Detail appexpression.ExpressionDetailView
}

// ProblemPageData 聚合单个公开问题页的完整直出数据。
type ProblemPageData struct {
	Problem appproblem.ProblemView
	Answers []appproblem.AnswerView
}

// UserPageData 聚合单个公开用户主页的完整直出数据。
type UserPageData struct {
	Profile     appcatalogue.ProfileView
	Stats       appcatalogue.ProfileStatsView
	Expressions []appexpression.ExpressionView
	Actions     []apppersonalaction.ActionView
}

// Service 编排公开内容页的只读数据查询与站点地图生成。
type Service struct {
	repo        SitemapRepository
	catalogue   *appcatalogue.Service
	expressions *appexpression.Service
	problems    *appproblem.Service
	actions     *apppersonalaction.Service
}

// New 创建 SEO 聚合服务。
func New(
	repo SitemapRepository,
	catalogue *appcatalogue.Service,
	expressions *appexpression.Service,
	problems *appproblem.Service,
	actions *apppersonalaction.Service,
) *Service {
	return &Service{
		repo:        repo,
		catalogue:   catalogue,
		expressions: expressions,
		problems:    problems,
		actions:     actions,
	}
}

// ListSitemapItems 读取可供百度/Google 收录的公开页面列表。
func (s *Service) ListSitemapItems(ctx context.Context) ([]SitemapItem, error) {
	if s.repo == nil {
		return nil, nil
	}
	return s.repo.ListPublicSitemapItems(ctx, 5000)
}

// GetGraphPage 读取公开引文图及其下问题与观点概览。
func (s *Service) GetGraphPage(ctx context.Context, graphUUID string) (GraphPageData, error) {
	graphUUID = strings.TrimSpace(graphUUID)
	if !id.Valid(graphUUID) {
		return GraphPageData{}, fault.New(fault.NotFound, "引文图不存在")
	}
	graph, err := s.catalogue.Graph(ctx, graphUUID)
	if err != nil {
		return GraphPageData{}, err
	}
	probs, _ := s.problems.List(ctx, graphUUID, "", "answers", 1, 30)
	exprs, _ := s.expressions.ListByGraph(ctx, "", graphUUID, "", "", "", false, "citations", 1, 50)
	return GraphPageData{
		Graph:       graph,
		Problems:    probs.Items,
		Expressions: exprs.Items,
	}, nil
}

// GetExpressionPage 读取公开观点详情（不含任何私有标签）。
func (s *Service) GetExpressionPage(ctx context.Context, expressionUUID string) (ExpressionPageData, error) {
	expressionUUID = strings.TrimSpace(expressionUUID)
	if !id.Valid(expressionUUID) {
		return ExpressionPageData{}, fault.New(fault.NotFound, "观点不存在")
	}
	detail, err := s.expressions.GetInfo(ctx, "", expressionUUID)
	if err != nil {
		return ExpressionPageData{}, err
	}
	return ExpressionPageData{Detail: detail}, nil
}

// GetProblemPage 读取公开问题规则及其下合规回答列表。
func (s *Service) GetProblemPage(ctx context.Context, problemUUID string) (ProblemPageData, error) {
	problemUUID = strings.TrimSpace(problemUUID)
	if !id.Valid(problemUUID) {
		return ProblemPageData{}, fault.New(fault.NotFound, "问题不存在")
	}
	prob, err := s.problems.Get(ctx, problemUUID)
	if err != nil {
		return ProblemPageData{}, err
	}
	answers, _ := s.problems.ListAnswers(ctx, problemUUID, "", 1, 50)
	return ProblemPageData{
		Problem: prob,
		Answers: answers.Items,
	}, nil
}

// GetUserPage 读取公开用户主页资料、统计、公开观点与近期公开行动。
func (s *Service) GetUserPage(ctx context.Context, userUUID string) (UserPageData, error) {
	userUUID = strings.TrimSpace(userUUID)
	if !id.Valid(userUUID) {
		return UserPageData{}, fault.New(fault.NotFound, "用户不存在")
	}
	profile, err := s.catalogue.ProfileInfo(ctx, userUUID)
	if err != nil {
		return UserPageData{}, err
	}
	stats, _ := s.catalogue.ProfileStats(ctx, userUUID)
	exprs, _ := s.expressions.ListByAuthor(ctx, "", userUUID, "", "citations", 1, 30)
	actions, _ := s.actions.ListByAuthor(ctx, userUUID, "", "latest", 1, 20)
	return UserPageData{
		Profile:     profile,
		Stats:       stats,
		Expressions: exprs.Items,
		Actions:     actions.Items,
	}, nil
}
