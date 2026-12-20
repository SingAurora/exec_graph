package expression

import (
	"context"
	"strings"

	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// GetInfo 读取单篇表达详情：突出最终观点文本，同时附带依据行动、引文、被引用列表、已确认 AI 对话记录与当前登录用户的私有标签。
func (s *Service) GetInfo(ctx context.Context, viewerUUID, expressionUUID string) (ExpressionDetailView, error) {
	ref := strings.TrimSpace(expressionUUID)
	if !id.ValidOrCode('E', ref) {
		return ExpressionDetailView{}, fault.New(fault.Invalid, "观点标识无效")
	}
	expr, err := s.repo.FindExpressionByUUID(ctx, ref)
	if err != nil {
		return ExpressionDetailView{}, err
	}
	evidence, citations, citedBy, messages, err := s.repo.LoadDetailExtras(ctx, expr)
	if err != nil {
		return ExpressionDetailView{}, err
	}
	if evidence == nil {
		evidence = []EvidenceActionView{}
	}
	if citations == nil {
		citations = []CitationView{}
	}
	if citedBy == nil {
		citedBy = []CitationView{}
	}
	view := toExpressionView(expr)
	if id.Valid(viewerUUID) {
		if tagMap, err := s.repo.LoadUserTagsForExpressions(ctx, viewerUUID, []string{expr.UUID}); err == nil {
			view.MyTags = tagMap[expr.UUID]
		}
	}
	return ExpressionDetailView{
		ExpressionView:   view,
		ConversationUUID: expr.ConversationUUID,
		EvidenceActions:  evidence,
		Citations:        citations,
		CitedBy:          citedBy,
		Messages:         toMessageViews(messages),
	}, nil
}

// ListByGraph 分页读取指定引文图（或 graphUUID 为空时全部未删除引文图）下的表达列表，支持关键词、私有标签精确/模糊筛选与排序。
func (s *Service) ListByGraph(ctx context.Context, viewerUUID, graphUUID, keyword, tag, tagPrefix string, onlyTagged bool, sort string, page, pageSize int) (ExpressionPage, error) {
	graphUUID = strings.TrimSpace(graphUUID)
	if graphUUID != "" && !id.Valid(graphUUID) {
		return ExpressionPage{}, fault.New(fault.Invalid, "图标识无效")
	}
	normTag, err := normalizeSingleTag(tag)
	if err != nil {
		return ExpressionPage{}, err
	}
	normTagPrefix, err := normalizeSingleTag(tagPrefix)
	if err != nil {
		return ExpressionPage{}, err
	}
	if (normTag != "" || normTagPrefix != "" || onlyTagged) && !id.Valid(viewerUUID) {
		return ExpressionPage{}, fault.New(fault.Unauthenticated, "请先登录后使用私有标签筛选")
	}
	normSort, err := normalizeSort(sort, "citations")
	if err != nil {
		return ExpressionPage{}, err
	}
	page, pageSize, offset := normalizePagination(page, pageSize)
	items, total, err := s.repo.ListByGraph(ctx, viewerUUID, graphUUID, strings.TrimSpace(keyword), normTag, normTagPrefix, onlyTagged, normSort, offset, pageSize)
	if err != nil {
		return ExpressionPage{}, err
	}
	res := toExpressionPage(items, page, pageSize, offset, total)
	s.hydrateViewerTags(ctx, viewerUUID, &res)
	return res, nil
}

// ListByAuthor 分页读取指定作者发布的表达列表，支持关键词、排序，并为已登录查看者回显本人私有标签。
func (s *Service) ListByAuthor(ctx context.Context, viewerUUID, authorUUID, keyword, sort string, page, pageSize int) (ExpressionPage, error) {
	if !id.Valid(authorUUID) {
		return ExpressionPage{}, fault.New(fault.Invalid, "用户标识无效")
	}
	normSort, err := normalizeSort(sort, "latest")
	if err != nil {
		return ExpressionPage{}, err
	}
	page, pageSize, offset := normalizePagination(page, pageSize)
	items, total, err := s.repo.ListByAuthor(ctx, authorUUID, strings.TrimSpace(keyword), normSort, offset, pageSize)
	if err != nil {
		return ExpressionPage{}, err
	}
	res := toExpressionPage(items, page, pageSize, offset, total)
	s.hydrateViewerTags(ctx, viewerUUID, &res)
	return res, nil
}

// ListFeed 分页读取发现页跨图表达流，默认按被引用次数排序，支持关键词与本人私有标签精确/前缀筛选。
func (s *Service) ListFeed(ctx context.Context, viewerUUID, keyword, tag, tagPrefix string, onlyTagged bool, sort string, page, pageSize int) (ExpressionPage, error) {
	return s.ListByGraph(ctx, viewerUUID, "", keyword, tag, tagPrefix, onlyTagged, sort, page, pageSize)
}

// ListHighlights 读取指定用户主页置顶的精选表达列表。
func (s *Service) ListHighlights(ctx context.Context, userUUID string) (HighlightListView, error) {
	if !id.Valid(userUUID) {
		return HighlightListView{}, fault.New(fault.Invalid, "用户标识无效")
	}
	items, err := s.repo.ListHighlights(ctx, userUUID)
	if err != nil {
		return HighlightListView{}, err
	}
	views := make([]ExpressionView, 0, len(items))
	for _, item := range items {
		views = append(views, toExpressionView(item))
	}
	return HighlightListView{Items: views}, nil
}

// ListFollowingExpressions 分页读取当前用户关注的人与关注图下的最新表达。
func (s *Service) ListFollowingExpressions(ctx context.Context, userUUID string, page, pageSize int) (ExpressionPage, error) {
	if !id.Valid(userUUID) {
		return ExpressionPage{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	page, pageSize, offset := normalizePagination(page, pageSize)
	items, total, err := s.repo.ListFollowingExpressions(ctx, userUUID, offset, pageSize)
	if err != nil {
		return ExpressionPage{}, err
	}
	res := toExpressionPage(items, page, pageSize, offset, total)
	s.hydrateViewerTags(ctx, userUUID, &res)
	return res, nil
}

func (s *Service) hydrateViewerTags(ctx context.Context, viewerUUID string, res *ExpressionPage) {
	if !id.Valid(viewerUUID) || res == nil || len(res.Items) == 0 {
		return
	}
	exprIDs := make([]string, len(res.Items))
	for i, item := range res.Items {
		exprIDs[i] = item.UUID
	}
	tagMap, err := s.repo.LoadUserTagsForExpressions(ctx, viewerUUID, exprIDs)
	if err != nil {
		return
	}
	for i := range res.Items {
		if tags := tagMap[res.Items[i].UUID]; len(tags) > 0 {
			res.Items[i].MyTags = tags
		}
	}
}

// ListFollowingCitations 分页读取他人引用当前用户表达的引文动态。
func (s *Service) ListFollowingCitations(ctx context.Context, userUUID string, page, pageSize int) (CitationPage, error) {
	if !id.Valid(userUUID) {
		return CitationPage{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	page, pageSize, offset := normalizePagination(page, pageSize)
	items, total, err := s.repo.ListFollowingCitations(ctx, userUUID, offset, pageSize)
	if err != nil {
		return CitationPage{}, err
	}
	if items == nil {
		items = []CitationView{}
	}
	return CitationPage{
		Items:    items,
		Page:     page,
		PageSize: pageSize,
		Total:    total,
		HasMore:  int64(offset+len(items)) < total,
	}, nil
}

// GraphNetwork 读取某张图的完整引文关系网络（节点为表达，边为他人引用），用于「探索」画布。
func (s *Service) GraphNetwork(ctx context.Context, graphUUID string) (GraphNetworkView, error) {
	if !id.Valid(graphUUID) {
		return GraphNetworkView{}, fault.New(fault.Invalid, "图标识无效")
	}
	exprs, cites, err := s.repo.LoadGraphNetwork(ctx, graphUUID)
	if err != nil {
		return GraphNetworkView{}, err
	}
	views := make([]ExpressionView, 0, len(exprs))
	for _, e := range exprs {
		views = append(views, toExpressionView(e))
	}
	if cites == nil {
		cites = []CitationView{}
	}
	return GraphNetworkView{
		GraphUUID:   graphUUID,
		Expressions: views,
		Citations:   cites,
	}, nil
}

func normalizeSort(raw, fallback string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return fallback, nil
	}
	switch s {
	case "latest", "citations":
		return s, nil
	default:
		return "", fault.New(fault.Invalid, "排序方式不合法")
	}
}

func normalizePagination(page, pageSize int) (int, int, int) {
	if page < 1 {
		page = 1
	}
	if pageSize <= 0 {
		pageSize = defaultExprPageSize
	}
	if pageSize > constants.MaxPageSize {
		pageSize = constants.MaxPageSize
	}
	return page, pageSize, (page - 1) * pageSize
}

func toExpressionPage(items []StoredExpression, page, pageSize, offset int, total int64) ExpressionPage {
	views := make([]ExpressionView, 0, len(items))
	for _, item := range items {
		views = append(views, toExpressionView(item))
	}
	return ExpressionPage{
		Items:    views,
		Page:     page,
		PageSize: pageSize,
		Total:    total,
		HasMore:  int64(offset+len(views)) < total,
	}
}
