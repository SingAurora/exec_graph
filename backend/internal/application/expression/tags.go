package expression

import (
	"context"
	"fmt"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// SetTags 全量覆盖设置当前登录用户对指定观点的私有标签；仅本人可见，不影响他人也不参与 AI 推理。
func (s *Service) SetTags(ctx context.Context, userUUID string, input SetTagsInput) (ExpressionTagsView, error) {
	if !id.Valid(userUUID) {
		return ExpressionTagsView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	exprUUID := strings.TrimSpace(input.ExpressionUUID)
	if !id.ValidOrCode('E', exprUUID) {
		return ExpressionTagsView{}, fault.New(fault.Invalid, "观点标识无效")
	}
	cleanTags, err := normalizeUserTags(input.Tags)
	if err != nil {
		return ExpressionTagsView{}, err
	}
	expr, err := s.repo.FindExpressionByUUID(ctx, exprUUID)
	if err != nil {
		return ExpressionTagsView{}, err
	}
	if _, err := s.repo.FindGraphMeta(ctx, expr.GraphUUID); err != nil {
		return ExpressionTagsView{}, err
	}
	saved, err := s.repo.ReplaceUserTags(ctx, userUUID, expr.GraphUUID, expr.UUID, cleanTags)
	if err != nil {
		return ExpressionTagsView{}, err
	}
	if saved == nil {
		saved = []string{}
	}
	return ExpressionTagsView{
		ExpressionUUID: expr.UUID,
		Tags:           saved,
	}, nil
}

// ListUserTags 返回当前登录用户在指定引文图（或全局）用过的私有标签统计与历史标签建议。
func (s *Service) ListUserTags(ctx context.Context, userUUID, graphUUID string) (UserTagListView, error) {
	if !id.Valid(userUUID) {
		return UserTagListView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	gid := strings.TrimSpace(graphUUID)
	if gid != "" && !id.Valid(gid) {
		return UserTagListView{}, fault.New(fault.Invalid, "图标识无效")
	}
	items, allTags, err := s.repo.ListUserTags(ctx, userUUID, gid)
	if err != nil {
		return UserTagListView{}, err
	}
	if items == nil {
		items = []TagSummaryView{}
	}
	if allTags == nil {
		allTags = []string{}
	}
	return UserTagListView{
		Items:   items,
		AllTags: allTags,
	}, nil
}

func normalizeSingleTag(raw string) (string, error) {
	cleaned := strings.TrimSpace(raw)
	cleaned = strings.TrimLeft(cleaned, "#＃")
	cleaned = strings.TrimSpace(cleaned)
	if cleaned == "" {
		return "", nil
	}
	for _, r := range cleaned {
		if r == '\n' || r == '\r' || r == '\t' || unicode.IsControl(r) || unicode.Is(unicode.Cf, r) {
			return "", fault.New(fault.Invalid, "标签不能包含换行或不可见控制字符")
		}
	}
	if utf8.RuneCountInString(cleaned) > constants.ExpressionTagMaxRunes {
		return "", fault.New(fault.Invalid, fmt.Sprintf("单个标签不能超过 %d 字", constants.ExpressionTagMaxRunes))
	}
	return cleaned, nil
}

func normalizeUserTags(raw []string) ([]string, error) {
	if len(raw) == 0 {
		return []string{}, nil
	}
	seen := make(map[string]struct{}, len(raw))
	out := make([]string, 0, len(raw))
	for _, item := range raw {
		tag, err := normalizeSingleTag(item)
		if err != nil {
			return nil, err
		}
		if tag == "" {
			continue
		}
		key := strings.ToLower(tag)
		if _, dup := seen[key]; dup {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, tag)
		if len(out) > constants.ExpressionMaxUserTags {
			return nil, fault.New(fault.Invalid, fmt.Sprintf("单条观点最多添加 %d 个私有标签", constants.ExpressionMaxUserTags))
		}
	}
	return out, nil
}
