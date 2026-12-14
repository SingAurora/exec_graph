package expression

import (
	"context"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// Create 确认一轮成功的 AI 推理结果并正式发布表达。
func (s *Service) Create(ctx context.Context, userUUID string, input CreateInput) (ExpressionView, error) {
	if !id.Valid(userUUID) {
		return ExpressionView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.GenerationUUID) {
		return ExpressionView{}, fault.New(fault.Invalid, "生成记录标识无效")
	}
	gen, err := s.repo.FindGeneration(ctx, input.GenerationUUID)
	if err != nil {
		return ExpressionView{}, err
	}
	if gen.RequestedByUUID != userUUID {
		return ExpressionView{}, fault.New(fault.Forbidden, "只能发布本人的推理生成结果")
	}
	if gen.Status != "succeeded" || strings.TrimSpace(gen.GeneratedMarkdown) == "" {
		return ExpressionView{}, fault.New(fault.Conflict, "当前生成尚未完成或不可发布")
	}
	if utf8.RuneCountInString(strings.TrimSpace(gen.GeneratedTitle)) > constants.ExpressionMaxTitleRunes {
		return ExpressionView{}, fault.New(fault.Invalid, fmt.Sprintf("观点标题不能超过 %d 字", constants.ExpressionMaxTitleRunes))
	}
	if utf8.RuneCountInString(strings.TrimSpace(gen.GeneratedMarkdown)) > constants.ExpressionMaxMarkdownRunes {
		return ExpressionView{}, fault.New(fault.Invalid, fmt.Sprintf("观点正文不能超过 %d 字", constants.ExpressionMaxMarkdownRunes))
	}
	if gen.ExpressionUUID != nil && *gen.ExpressionUUID != "" {
		return ExpressionView{}, fault.New(fault.Invalid, "该生成记录用于修改已有观点，请调用更新接口")
	}
	if gen.ProblemUUID != nil && strings.TrimSpace(*gen.ProblemUUID) != "" {
		if !gen.ProblemRuleSatisfied {
			return ExpressionView{}, fault.New(fault.Conflict, "当前观点尚未满足所选问题的规则，请继续在 AI 对话中完善后再发布")
		}
		if _, err := s.repo.FindProblemByUUID(ctx, gen.GraphUUID, *gen.ProblemUUID); err != nil {
			return ExpressionView{}, err
		}
	}
	cleanCites, _, err := s.validateCitations(ctx, gen.GraphUUID, userUUID, nil, gen.Citations, true)
	if err != nil {
		return ExpressionView{}, err
	}
	gen.Citations = cleanCites
	created, err := s.repo.ConfirmCreate(ctx, gen, userUUID)
	if err != nil {
		return ExpressionView{}, err
	}
	return toExpressionView(created), nil
}

// Update 确认继续对话的新一轮 AI 生成结果，更新已有表达的最终文本及前提关联。
func (s *Service) Update(ctx context.Context, userUUID string, input UpdateInput) (ExpressionView, error) {
	if !id.Valid(userUUID) {
		return ExpressionView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.ExpressionUUID) || !id.Valid(input.GenerationUUID) || input.Version == 0 {
		return ExpressionView{}, fault.New(fault.Invalid, "观点更新参数无效")
	}
	gen, err := s.repo.FindGeneration(ctx, input.GenerationUUID)
	if err != nil {
		return ExpressionView{}, err
	}
	if gen.RequestedByUUID != userUUID {
		return ExpressionView{}, fault.New(fault.Forbidden, "只能使用本人的推理生成结果")
	}
	if gen.Status != "succeeded" || strings.TrimSpace(gen.GeneratedMarkdown) == "" {
		return ExpressionView{}, fault.New(fault.Conflict, "当前生成尚未完成或不可保存")
	}
	if utf8.RuneCountInString(strings.TrimSpace(gen.GeneratedTitle)) > constants.ExpressionMaxTitleRunes {
		return ExpressionView{}, fault.New(fault.Invalid, fmt.Sprintf("观点标题不能超过 %d 字", constants.ExpressionMaxTitleRunes))
	}
	if utf8.RuneCountInString(strings.TrimSpace(gen.GeneratedMarkdown)) > constants.ExpressionMaxMarkdownRunes {
		return ExpressionView{}, fault.New(fault.Invalid, fmt.Sprintf("观点正文不能超过 %d 字", constants.ExpressionMaxMarkdownRunes))
	}
	existing, err := s.repo.FindExpressionByUUID(ctx, input.ExpressionUUID)
	if err != nil {
		return ExpressionView{}, err
	}
	if existing.AuthorUUID != userUUID {
		return ExpressionView{}, fault.New(fault.Forbidden, "只能修改自己的观点")
	}
	if existing.GraphUUID != gen.GraphUUID {
		return ExpressionView{}, fault.New(fault.Invalid, "生成记录与观点所属引文图不一致")
	}
	if gen.ProblemUUID != nil && strings.TrimSpace(*gen.ProblemUUID) != "" {
		if !gen.ProblemRuleSatisfied {
			return ExpressionView{}, fault.New(fault.Conflict, "当前观点尚未满足所选问题的规则，请继续在 AI 对话中完善后再更新")
		}
		if _, err := s.repo.FindProblemByUUID(ctx, existing.GraphUUID, *gen.ProblemUUID); err != nil {
			return ExpressionView{}, err
		}
	}
	cleanCites, _, err := s.validateCitations(ctx, existing.GraphUUID, userUUID, &existing, gen.Citations, true)
	if err != nil {
		return ExpressionView{}, err
	}
	gen.Citations = cleanCites
	updated, err := s.repo.ConfirmUpdate(ctx, input.ExpressionUUID, userUUID, input.Version, gen)
	if err != nil {
		return ExpressionView{}, err
	}
	return toExpressionView(updated), nil
}

// Delete 逻辑删除作者本人发布的表达。
func (s *Service) Delete(ctx context.Context, userUUID string, input DeleteInput) error {
	if !id.Valid(userUUID) {
		return fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.ExpressionUUID) {
		return fault.New(fault.Invalid, "观点标识无效")
	}
	return s.repo.SoftDelete(ctx, input.ExpressionUUID, userUUID)
}

func (s *Service) validateActions(ctx context.Context, authorUUID string, raw []string) ([]string, []ActionPremise, error) {
	if len(raw) == 0 {
		return []string{}, nil, nil
	}
	seen := make(map[string]struct{}, len(raw))
	ids := make([]string, 0, len(raw))
	for _, item := range raw {
		v := strings.TrimSpace(item)
		if v == "" {
			continue
		}
		if !id.Valid(v) {
			return nil, nil, fault.New(fault.Invalid, "依据行动标识无效")
		}
		if _, ok := seen[v]; ok {
			continue
		}
		seen[v] = struct{}{}
		ids = append(ids, v)
	}
	if len(ids) > maxEvidenceActions {
		return nil, nil, fault.New(fault.Invalid, fmt.Sprintf("单条观点最多关联 %d 条个人行动依据", maxEvidenceActions))
	}
	if len(ids) == 0 {
		return []string{}, nil, nil
	}
	found, err := s.repo.FindActionsByUUIDs(ctx, authorUUID, ids)
	if err != nil {
		return nil, nil, err
	}
	if len(found) != len(ids) {
		return nil, nil, fault.New(fault.Invalid, "只能选择本人行动库中未删除的行动作为依据")
	}
	return ids, found, nil
}

func (s *Service) validateCitations(ctx context.Context, graphUUID, authorUUID string, existing *StoredExpression, raw []CitationInput, requireFilled bool) ([]CitationInput, []CitationPremise, error) {
	if len(raw) == 0 {
		return []CitationInput{}, nil, nil
	}
	seen := make(map[string]struct{}, len(raw))
	clean := make([]CitationInput, 0, len(raw))
	sourceIDs := make([]string, 0, len(raw))
	for _, item := range raw {
		src := strings.TrimSpace(item.SourceExpressionUUID)
		if !id.Valid(src) {
			return nil, nil, fault.New(fault.Invalid, "被引用观点标识无效")
		}
		if existing != nil && src == existing.UUID {
			return nil, nil, fault.New(fault.Invalid, "不能引用当前观点自身")
		}
		if _, ok := seen[src]; ok {
			continue
		}
		stance := strings.TrimSpace(item.Stance)
		if stance != "" && stance != "adopt" && stance != "doubt" && stance != "reject" {
			return nil, nil, fault.New(fault.Invalid, "引用立场只能是 adopt、doubt 或 reject")
		}
		opinion := strings.TrimSpace(item.Opinion)
		if utf8.RuneCountInString(opinion) > constants.ExpressionStanceOpinionLimit {
			return nil, nil, fault.New(fault.Invalid, "引用评语不能超过 256 字")
		}
		seen[src] = struct{}{}
		clean = append(clean, CitationInput{SourceExpressionUUID: src, Stance: stance, Opinion: opinion})
		sourceIDs = append(sourceIDs, src)
	}
	if len(clean) > maxExpressionCites {
		return nil, nil, fault.New(fault.Invalid, fmt.Sprintf("单条观点最多引用 %d 条观点", maxExpressionCites))
	}
	found, err := s.repo.FindExpressionsByUUIDs(ctx, sourceIDs)
	if err != nil {
		return nil, nil, err
	}
	byID := make(map[string]CitationPremise, len(found))
	for _, f := range found {
		byID[f.UUID] = f
	}
	premises := make([]CitationPremise, 0, len(clean))
	for i := range clean {
		src, ok := byID[clean[i].SourceExpressionUUID]
		if !ok {
			return nil, nil, fault.New(fault.Invalid, "所选引用观点不存在或已删除")
		}
		if src.AuthorUUID == authorUUID {
			clean[i].Stance = "adopt"
			clean[i].Opinion = constants.SelfCitationFixedOpinion
		} else if requireFilled && (clean[i].Stance == "" || clean[i].Opinion == "") {
			return nil, nil, fault.New(fault.Conflict, "还有引用观点尚未由 AI 补全态度与理由，请先在 AI 对话中说明你的看法后再发布")
		}
		if existing != nil {
			hasCycle, err := s.repo.HasCitationPath(ctx, existing.UUID, src.UUID)
			if err != nil {
				return nil, nil, err
			}
			if hasCycle {
				return nil, nil, fault.New(fault.Invalid, "引用关系不能形成循环")
			}
		}
		src.Stance = clean[i].Stance
		src.Opinion = clean[i].Opinion
		premises = append(premises, src)
	}
	return clean, premises, nil
}
